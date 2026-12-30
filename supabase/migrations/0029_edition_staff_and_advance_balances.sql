-- Edition-scoped access for non-super administrators.
create table admin_edition_assignments (
  admin_user_id uuid not null references admin_users(id) on delete cascade,
  edition_id uuid not null references event_editions(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (admin_user_id, edition_id)
);
create index admin_edition_assignments_edition_idx on admin_edition_assignments (edition_id, admin_user_id);
alter table admin_edition_assignments enable row level security;
revoke all on admin_edition_assignments from public, anon, authenticated;
grant all on admin_edition_assignments to service_role;

create or replace function set_admin_access_scope(
  p_admin_id uuid, p_role text, p_active boolean, p_edition_ids uuid[]
) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(724901);
  if p_role is null or p_role not in ('super_admin', 'registration_admin', 'finance_admin') then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if not exists (select 1 from admin_users where id = p_admin_id) then
    raise exception 'admin_not_found' using errcode = 'P0001';
  end if;
  if p_role <> 'super_admin' and cardinality(coalesce(p_edition_ids, '{}'::uuid[])) = 0 then
    raise exception 'edition_assignment_required' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_edition_ids, '{}'::uuid[])) requested(id)
    left join event_editions edition on edition.id = requested.id
    where edition.id is null
  ) then raise exception 'invalid_edition_assignment' using errcode = 'P0001'; end if;
  if (p_role <> 'super_admin' or not p_active) and not exists (
    select 1 from admin_users where role_code = 'super_admin' and active and id <> p_admin_id
  ) then raise exception 'invalid_state' using errcode = 'P0001'; end if;

  update admin_users set role_code = p_role, active = p_active where id = p_admin_id;
  delete from admin_edition_assignments where admin_user_id = p_admin_id;
  if p_role <> 'super_admin' then
    insert into admin_edition_assignments (admin_user_id, edition_id)
    select p_admin_id, distinct_editions.id
    from (select distinct unnest(coalesce(p_edition_ids, '{}'::uuid[])) as id) distinct_editions;
  end if;
end $$;
revoke all on function set_admin_access_scope(uuid, text, boolean, uuid[]) from public, anon, authenticated;
grant execute on function set_admin_access_scope(uuid, text, boolean, uuid[]) to service_role;

alter table registrations add column seat_held boolean not null default false;

-- Serialize capacity checks with advance holds and confirmations.
create or replace function register_for_edition(p_edition_code text, p_data jsonb)
returns table (registration_id uuid, reference text)
language plpgsql security definer set search_path = public as $$
declare
  ed event_editions;
  pid uuid;
  rid uuid;
  ref text;
  tries int := 0;
  occupied int;
  participant_email text := nullif(p_data->>'email','');
  participant_mobile text := nullif(p_data->>'mobile','');
begin
  select * into ed from event_editions where code = p_edition_code for update;
  if not found then raise exception 'edition_not_found' using errcode = 'P0001'; end if;
  if not ed.registration_open or ed.status in ('draft','completed','archived') then
    raise exception 'registration_closed' using errcode = 'P0001'; end if;
  if ed.registration_deadline is not null and now() > ed.registration_deadline then
    raise exception 'deadline_passed' using errcode = 'P0001'; end if;
  select count(*) into occupied from registrations
    where edition_id = ed.id and (status = 'confirmed' or seat_held);
  if occupied >= ed.capacity and not ed.waitlist_enabled then
    raise exception 'capacity_reached' using errcode = 'P0001';
  end if;

  if participant_email is null then
    perform pg_advisory_xact_lock(hashtextextended('registration-mobile:' || participant_mobile, 0));
    select id into pid from participants where mobile = participant_mobile order by created_at, id limit 1 for update;
    if pid is null then
      insert into participants (full_name,email,mobile,whatsapp,organization,designation,department,city)
      values (p_data->>'full_name', null, participant_mobile, nullif(p_data->>'whatsapp',''),
              nullif(p_data->>'organization',''), nullif(p_data->>'designation',''), nullif(p_data->>'department',''), nullif(p_data->>'city',''))
      returning id into pid;
    else
      update participants set
        full_name = p_data->>'full_name', mobile = participant_mobile,
        whatsapp = coalesce(nullif(p_data->>'whatsapp',''), participants.whatsapp),
        organization = coalesce(nullif(p_data->>'organization',''), participants.organization),
        designation = coalesce(nullif(p_data->>'designation',''), participants.designation),
        department = coalesce(nullif(p_data->>'department',''), participants.department),
        city = coalesce(nullif(p_data->>'city',''), participants.city)
      where id = pid;
    end if;
  else
    insert into participants (full_name,email,mobile,whatsapp,organization,designation,department,city)
    values (p_data->>'full_name', participant_email, participant_mobile, nullif(p_data->>'whatsapp',''),
            nullif(p_data->>'organization',''), nullif(p_data->>'designation',''), nullif(p_data->>'department',''), nullif(p_data->>'city',''))
    on conflict (email) do update set
      full_name = excluded.full_name, mobile = coalesce(excluded.mobile, participants.mobile),
      whatsapp = coalesce(excluded.whatsapp, participants.whatsapp),
      organization = coalesce(excluded.organization, participants.organization),
      designation = coalesce(excluded.designation, participants.designation),
      department = coalesce(excluded.department, participants.department),
      city = coalesce(excluded.city, participants.city)
    returning id into pid;
  end if;

  if exists (select 1 from registrations r where r.edition_id = ed.id and r.participant_id = pid) then
    raise exception 'duplicate_registration' using errcode = 'P0001'; end if;

  loop
    ref := gen_registration_reference(ed.code);
    begin
      insert into registrations (edition_id,participant_id,reference,category,previous_participation,
                                 consent_at,status,details_snapshot)
      values (ed.id, pid, ref, nullif(p_data->>'category',''),
              coalesce((p_data->>'previous_participation')::boolean,false), now(),
              'payment_pending', p_data)
      returning id into rid;
      exit;
    exception when unique_violation then
      if exists (select 1 from registrations r where r.edition_id = ed.id and r.participant_id = pid) then
        raise exception 'duplicate_registration' using errcode = 'P0001'; end if;
      tries := tries + 1; if tries > 5 then raise; end if;
    end;
  end loop;

  insert into registration_history (registration_id, from_status, to_status, note)
  values (rid, null, 'payment_pending', 'registered');
  return query select rid, ref;
end $$;
revoke all on function register_for_edition(text, jsonb) from public, anon, authenticated;
grant execute on function register_for_edition(text, jsonb) to service_role;

-- A finance-admin receipt ledger; total fee is locked on the first accepted receipt.
alter table registrations
  add column agreed_total numeric(12,2) check (agreed_total is null or agreed_total > 0),
  add column agreed_currency char(3),
  add constraint registrations_agreed_total_currency_check
    check ((agreed_total is null and agreed_currency is null) or (agreed_total is not null and agreed_currency is not null));

create table registration_advance_receipts (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references registrations(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  currency char(3) not null,
  transaction_ref text,
  note text,
  accepted_by uuid not null references admin_users(id),
  created_at timestamptz not null default now()
);
create index registration_advance_receipts_registration_idx on registration_advance_receipts (registration_id, created_at);
alter table registration_advance_receipts enable row level security;
revoke all on registration_advance_receipts from public, anon, authenticated;
grant all on registration_advance_receipts to service_role;

create or replace function record_registration_advance(
  p_registration uuid,
  p_total numeric,
  p_amount numeric,
  p_currency text,
  p_transaction_ref text,
  p_note text,
  p_actor uuid
) returns numeric
language plpgsql security definer set search_path = public as $$
declare
  reg registrations;
  ed event_editions;
  received numeric;
  payments_received numeric;
  occupied integer;
  currency_code text := upper(trim(coalesce(p_currency, '')));
begin
  if p_total is null or p_amount is null or p_actor is null
    or p_total <= 0 or p_amount <= 0 or currency_code !~ '^[A-Z]{3}$' then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;
  select * into reg from registrations where id = p_registration for update;
  if not found then raise exception 'registration_not_found' using errcode = 'P0001'; end if;
  if reg.status not in ('submitted', 'payment_pending', 'proof_submitted', 'under_verification') then
    raise exception 'invalid_state' using errcode = 'P0001';
  end if;
  if reg.agreed_total is not null and (reg.agreed_total <> p_total or reg.agreed_currency <> currency_code) then
    raise exception 'balance_total_locked' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from payments
    where registration_id = reg.id and status in ('pending', 'proof_submitted', 'under_verification', 'verified')
  ) then raise exception 'payment_in_progress' using errcode = 'P0001'; end if;

  select coalesce(sum(amount), 0) into received
  from registration_advance_receipts where registration_id = reg.id;
  select coalesce(sum(greatest(0, payment.amount - coalesce(refund.total, 0))), 0) into payments_received
  from payments payment
  left join lateral (
    select sum(amount) as total from refunds where payment_id = payment.id
  ) refund on true
  where payment.registration_id = reg.id
    and payment.status in ('verified', 'partially_refunded', 'refunded');
  if received + payments_received + p_amount > p_total then raise exception 'invalid_amount' using errcode = 'P0001'; end if;

  select * into ed from event_editions where id = reg.edition_id for update;
  if not reg.seat_held then
    select count(*) into occupied from registrations
    where edition_id = reg.edition_id and (status = 'confirmed' or seat_held);
    if occupied >= ed.capacity then raise exception 'capacity_reached' using errcode = 'P0001'; end if;
  end if;

  perform set_config('app.actor', coalesce(p_actor::text, ''), true);
  perform set_config('app.note', 'advance payment recorded', true);
  update registrations set
    agreed_total = coalesce(agreed_total, p_total),
    agreed_currency = coalesce(agreed_currency, currency_code),
    seat_held = true,
    status = case when status = 'submitted' then 'payment_pending'::registration_status else status end
  where id = reg.id;
  insert into registration_advance_receipts
    (registration_id, amount, currency, transaction_ref, note, accepted_by)
  values
    (reg.id, p_amount, currency_code, nullif(trim(p_transaction_ref), ''), nullif(trim(p_note), ''), p_actor);
  return p_total - received - p_amount;
end $$;
revoke all on function record_registration_advance(uuid, numeric, numeric, text, text, text, uuid) from public, anon, authenticated;
grant execute on function record_registration_advance(uuid, numeric, numeric, text, text, text, uuid) to service_role;

-- An advance reserves capacity; confirming a held registration consumes that same seat.
create or replace function confirm_registration(p_registration uuid, p_actor uuid)
returns registration_status
language plpgsql security definer set search_path = public as $$
declare reg registrations; ed event_editions; taken int; result registration_status;
  advances_received numeric; payments_received numeric;
begin
  perform set_config('app.actor', coalesce(p_actor::text, ''), true);
  perform set_config('app.note', '', true);
  select * into reg from registrations where id = p_registration for update;
  if not found then raise exception 'registration_not_found' using errcode = 'P0001'; end if;
  if reg.status = 'confirmed' then return 'confirmed'; end if;
  if reg.status in ('rejected','cancelled') then raise exception 'invalid_state' using errcode = 'P0001'; end if;
  if reg.agreed_total is not null then
    select coalesce(sum(amount), 0) into advances_received
    from registration_advance_receipts where registration_id = reg.id;
    select coalesce(sum(greatest(0, payment.amount - coalesce(refund.total, 0))), 0) into payments_received
    from payments payment
    left join lateral (
      select sum(amount) as total from refunds where payment_id = payment.id
    ) refund on true
    where payment.registration_id = reg.id
      and payment.status in ('verified', 'partially_refunded', 'refunded');
    if advances_received + payments_received < reg.agreed_total then
      raise exception 'balance_due' using errcode = 'P0001';
    end if;
  end if;
  select * into ed from event_editions where id = reg.edition_id for update;
  select count(*) into taken from registrations where edition_id = ed.id and id <> reg.id
    and (status = 'confirmed' or seat_held);
  if taken < ed.capacity then
    update registrations set status = 'confirmed', confirmed_at = now(), waitlist_position = null, seat_held = false where id = reg.id;
    result := 'confirmed';
  elsif ed.waitlist_enabled then
    update registrations set status = 'waitlisted',
      waitlist_position = coalesce((select max(waitlist_position) from registrations where edition_id = ed.id), 0) + 1,
      seat_held = false where id = reg.id;
    result := 'waitlisted';
  else
    raise exception 'capacity_reached' using errcode = 'P0001';
  end if;
  return result;
end $$;

create or replace function set_registration_status(p_registration uuid, p_status registration_status, p_actor uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare reg registrations;
begin
  if p_status not in ('rejected','cancelled','waitlisted') then raise exception 'invalid_status' using errcode='P0001'; end if;
  perform set_config('app.actor', coalesce(p_actor::text, ''), true);
  perform set_config('app.note', coalesce(p_note, ''), true);
  select * into reg from registrations where id = p_registration for update;
  if not found then raise exception 'registration_not_found' using errcode='P0001'; end if;
  if reg.status = p_status then return; end if;
  if p_status in ('rejected','cancelled') and (p_note is null or length(trim(p_note)) < 3) then
    raise exception 'reason_required' using errcode='P0001'; end if;
  update registrations set status = p_status,
    confirmed_at = case when reg.status = 'confirmed' then null else confirmed_at end,
    waitlist_position = case when p_status = 'waitlisted'
      then coalesce((select max(waitlist_position) from registrations where edition_id = reg.edition_id), 0) + 1 else null end,
    seat_held = false
  where id = reg.id;
end $$;

-- When a finance-admin advance has been recorded, checkout may only collect the remaining balance.
create or replace function create_payment(p_registration uuid, p_method text, p_fee numeric, p_discount jsonb default '[]')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  reg registrations;
  s payment_settings;
  old payments;
  pid uuid;
  final_amount numeric;
  advance_received numeric := 0;
  payments_received numeric := 0;
  balance_due numeric;
begin
  select * into reg from registrations where id = p_registration for update;
  if not found then raise exception 'registration_not_found' using errcode='P0001'; end if;
  if reg.status in ('confirmed','rejected','cancelled') then raise exception 'invalid_state' using errcode='P0001'; end if;
  select * into s from payment_settings where edition_id = reg.edition_id and method_code = p_method and enabled;
  if not found then raise exception 'method_unavailable' using errcode='P0001'; end if;
  if s.deadline is not null and now() > s.deadline then raise exception 'payment_deadline_passed' using errcode='P0001'; end if;

  if p_fee is null or p_fee < 0 then raise exception 'invalid_amount' using errcode='P0001'; end if;
  final_amount := greatest(0, p_fee);
  if reg.agreed_total is not null then
    if trim(reg.agreed_currency::text) <> trim(s.currency::text) then
      raise exception 'method_unavailable' using errcode='P0001';
    end if;
    select coalesce(sum(amount), 0) into advance_received
    from registration_advance_receipts where registration_id = reg.id;
    select coalesce(sum(greatest(0, payment.amount - coalesce(refund.total, 0))), 0) into payments_received
    from payments payment
    left join lateral (
      select sum(amount) as total from refunds where payment_id = payment.id
    ) refund on true
    where payment.registration_id = reg.id
      and payment.status in ('verified', 'partially_refunded', 'refunded');
    balance_due := reg.agreed_total - advance_received - payments_received;
    if balance_due <= 0 or final_amount <> balance_due then raise exception 'invalid_amount' using errcode='P0001'; end if;
  else
    if final_amount > s.fee_amount then raise exception 'invalid_amount' using errcode='P0001'; end if;
  end if;

  select * into old from payments where registration_id = reg.id
    and status in ('pending','proof_submitted','under_verification','verified') for update;
  if found then
    if old.status <> 'pending' then raise exception 'payment_in_progress' using errcode='P0001'; end if;
    update payments set status = 'failed' where id = old.id;
    perform log_payment_event(old.id, 'superseded', 'pending', 'failed', old.amount, null, jsonb_build_object('new_method', p_method));
  end if;

  insert into payments (registration_id, method_code, status, amount, currency, fee_snapshot, settings_version)
  values (reg.id, p_method, 'pending', final_amount, s.currency,
    jsonb_build_object('base_fee', coalesce(reg.agreed_total, s.fee_amount), 'discounts', p_discount, 'final', final_amount,
      'currency', s.currency, 'settings_version', s.version, 'advance_received', advance_received, 'payment_received', payments_received),
    s.version)
  returning id into pid;
  perform log_payment_event(pid, 'created', null, 'pending', final_amount, null, jsonb_build_object('method', p_method));
  if reg.status = 'submitted' then update registrations set status = 'payment_pending' where id = reg.id; end if;
  return pid;
end $$;

revoke all on function create_payment(uuid, text, numeric, jsonb) from public, anon, authenticated;
grant execute on function create_payment(uuid, text, numeric, jsonb) to service_role;
