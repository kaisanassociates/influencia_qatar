create or replace function apply_referral_code_to_registration(p_registration uuid, p_code text)
returns table (applied_code text, discount_amount numeric)
language plpgsql security definer set search_path = public as $$
declare
  reg registrations;
  offer referral_codes;
  entered_code text;
  used_count bigint;
  advances_received numeric := 0;
  payments_received numeric := 0;
  remaining_balance numeric;
  applied_discount numeric;
begin
  entered_code := upper(trim(coalesce(p_code, '')));
  if entered_code !~ '^[A-Z0-9][A-Z0-9-]{2,31}$' then
    raise exception 'invalid_referral_code' using errcode = 'P0001';
  end if;

  select * into reg from registrations where id = p_registration for update;
  if not found then raise exception 'registration_not_found' using errcode = 'P0001'; end if;
  if reg.status in ('confirmed', 'rejected', 'cancelled') then
    raise exception 'referral_not_available' using errcode = 'P0001';
  end if;
  if exists (select 1 from referral_redemptions where registration_id = reg.id) then
    raise exception 'referral_already_applied' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from payments
    where registration_id = reg.id and status in ('pending', 'proof_submitted', 'under_verification', 'verified')
  ) then
    raise exception 'referral_payment_started' using errcode = 'P0001';
  end if;

  select * into offer from referral_codes
  where edition_id = reg.edition_id and code = entered_code and active
  for update;
  if not found then raise exception 'invalid_referral_code' using errcode = 'P0001'; end if;

  select count(*) + offer.purged_uses into used_count
  from referral_redemptions where referral_code_id = offer.id;
  if used_count >= offer.max_uses then raise exception 'referral_code_exhausted' using errcode = 'P0001'; end if;
  if exists (
    select 1 from referral_redemptions
    where referral_code_id = offer.id and participant_id = reg.participant_id
  ) then
    raise exception 'referral_already_used' using errcode = 'P0001';
  end if;

  applied_discount := offer.offer_amount;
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

    remaining_balance := greatest(0, reg.agreed_total - advances_received - payments_received);
    if remaining_balance <= 0 then raise exception 'referral_no_balance' using errcode = 'P0001'; end if;
    applied_discount := least(offer.offer_amount, remaining_balance);
  end if;

  insert into referral_redemptions (referral_code_id, participant_id, registration_id, discount_amount)
  values (offer.id, reg.participant_id, reg.id, applied_discount);

  return query select offer.code, applied_discount;
end $$;
revoke all on function apply_referral_code_to_registration(uuid, text) from public, anon, authenticated;
grant execute on function apply_referral_code_to_registration(uuid, text) to service_role;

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
  referral_amount numeric := 0;
  remaining_balance numeric;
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
  select coalesce(max(discount_amount), 0) into referral_amount
  from referral_redemptions where registration_id = reg.id;

  remaining_balance := greatest(0, p_total - received - payments_received);
  remaining_balance := greatest(0, remaining_balance - least(referral_amount, remaining_balance));
  if p_amount > remaining_balance then raise exception 'invalid_amount' using errcode = 'P0001'; end if;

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

  remaining_balance := greatest(0, p_total - received - payments_received - p_amount);
  return greatest(0, remaining_balance - least(referral_amount, remaining_balance));
end $$;
revoke all on function record_registration_advance(uuid, numeric, numeric, text, text, text, uuid) from public, anon, authenticated;
grant execute on function record_registration_advance(uuid, numeric, numeric, text, text, text, uuid) to service_role;

create or replace function confirm_registration(p_registration uuid, p_actor uuid)
returns registration_status
language plpgsql security definer set search_path = public as $$
declare
  reg registrations;
  ed event_editions;
  taken int;
  result registration_status;
  advances_received numeric;
  payments_received numeric;
  referral_amount numeric := 0;
  remaining_balance numeric;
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
    select coalesce(max(discount_amount), 0) into referral_amount
    from referral_redemptions where registration_id = reg.id;

    remaining_balance := greatest(0, reg.agreed_total - advances_received - payments_received);
    remaining_balance := greatest(0, remaining_balance - least(referral_amount, remaining_balance));
    if remaining_balance > 0 then raise exception 'balance_due' using errcode = 'P0001'; end if;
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
revoke all on function confirm_registration(uuid, uuid) from public, anon, authenticated;
grant execute on function confirm_registration(uuid, uuid) to service_role;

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
  referral_amount numeric := 0;
  remaining_balance numeric;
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
    select coalesce(max(discount_amount), 0) into referral_amount
    from referral_redemptions where registration_id = reg.id;

    remaining_balance := greatest(0, reg.agreed_total - advance_received - payments_received);
    remaining_balance := greatest(0, remaining_balance - least(referral_amount, remaining_balance));
    if remaining_balance <= 0 then raise exception 'invalid_amount' using errcode='P0001'; end if;
    if final_amount <> remaining_balance then raise exception 'payment_quote_changed' using errcode='P0001'; end if;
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

create or replace function enforce_referral_payment_quote() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  base_amount numeric;
  referral_amount numeric;
  agreed_total numeric;
begin
  select settings.fee_amount, redemption.discount_amount, reg.agreed_total
    into base_amount, referral_amount, agreed_total
  from registrations reg
  join payment_settings settings on settings.edition_id = reg.edition_id and settings.method_code = new.method_code
  left join referral_redemptions redemption on redemption.registration_id = reg.id
  where reg.id = new.registration_id;

  if found and agreed_total is null and referral_amount is not null
     and new.amount > greatest(0, base_amount - referral_amount) then
    raise exception 'payment_quote_changed' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function enforce_referral_payment_quote() from public, anon, authenticated;
