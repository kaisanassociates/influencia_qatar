-- Custom notification templates and automatic workflow dispatch.
alter table notification_templates
  add column label text,
  add column auto_triggers text[] not null default '{}';

alter table notification_templates
  add constraint notification_templates_custom_key_check
    check (key !~ '^custom_' or (key ~ '^custom_[0-9a-f]{16}$' and label is not null and length(trim(label)) between 3 and 80)),
  add constraint notification_templates_auto_triggers_check
    check (auto_triggers <@ array['registration_created','payment_submitted','payment_verified','registration_approved']::text[]),
  add constraint notification_templates_custom_triggers_check
    check (key ~ '^custom_' or cardinality(auto_triggers) = 0);

create table notification_auto_dispatches (
  registration_id uuid not null references registrations(id) on delete cascade,
  template_key text not null references notification_templates(key) on delete cascade,
  trigger text not null check (trigger in ('registration_created','payment_submitted','payment_verified','registration_approved')),
  status text not null default 'queued' check (status in ('queued','sent','failed')),
  attempted_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (registration_id, template_key, trigger)
);
alter table notification_auto_dispatches enable row level security;
revoke all on notification_auto_dispatches from anon, authenticated;
grant all on notification_auto_dispatches to service_role;

create table participant_purge_storage_cleanup (
  id uuid primary key default gen_random_uuid(),
  object_path text not null unique,
  created_at timestamptz not null default now()
);
alter table participant_purge_storage_cleanup enable row level security;
revoke all on participant_purge_storage_cleanup from anon, authenticated;
grant all on participant_purge_storage_cleanup to service_role;

-- Preserve referral-code usage limits while removing a participant's redemption history.
alter table referral_codes add column purged_uses integer not null default 0 check (purged_uses >= 0);

create or replace function redeem_registration_referral() returns trigger
language plpgsql security definer set search_path = public as $$
declare entered_code text; offer referral_codes; used_count bigint;
begin
  entered_code := upper(trim(coalesce(new.details_snapshot->>'referral_code', '')));
  if entered_code = '' then return new; end if;

  select * into offer from referral_codes
    where edition_id = new.edition_id and code = entered_code and active
    for update;
  if not found then raise exception 'invalid_referral_code' using errcode = 'P0001'; end if;

  select count(*) into used_count from referral_redemptions where referral_code_id = offer.id;
  used_count := used_count + offer.purged_uses;
  if used_count >= offer.max_uses then raise exception 'referral_code_exhausted' using errcode = 'P0001'; end if;
  if exists (select 1 from referral_redemptions where referral_code_id = offer.id and participant_id = new.participant_id) then
    raise exception 'referral_already_used' using errcode = 'P0001';
  end if;

  insert into referral_redemptions (referral_code_id, participant_id, registration_id, discount_amount)
  values (offer.id, new.participant_id, new.id, offer.offer_amount);
  return new;
end $$;
revoke all on function redeem_registration_referral() from public, anon, authenticated;
grant execute on function redeem_registration_referral() to service_role;

-- Immutable histories are deletable only inside the explicitly authorized purge RPC below.
create or replace function forbid_mutation() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' and current_setting('app.participant_purge', true) = 'on' then
    return old;
  end if;
  raise exception 'immutable_table' using errcode = 'P0001';
end $$;

create or replace function purge_participant_records(p_participant uuid, p_actor uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  registration_ids uuid[] := array[]::uuid[];
  registration_references text[] := array[]::text[];
  payment_ids uuid[] := array[]::uuid[];
  proof_ids uuid[] := array[]::uuid[];
  proof_paths text[] := array[]::text[];
  certificate_codes text[] := array[]::text[];
  gateway_order_ids text[] := array[]::text[];
  gateway_payment_ids text[] := array[]::text[];
  referral_count integer := 0;
  registration_count integer := 0;
  payment_count integer := 0;
  proof_count integer := 0;
  certificate_count integer := 0;
  notification_count integer := 0;
begin
  if not exists (select 1 from admin_users where id = p_actor and active and role_code = 'super_admin') then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  perform 1 from participants where id = p_participant for update;
  if not found then raise exception 'participant_not_found' using errcode = 'P0001'; end if;

  perform 1 from registrations where participant_id = p_participant for update;
  select coalesce(array_agg(id), array[]::uuid[]), coalesce(array_agg(reference), array[]::text[])
    into registration_ids, registration_references
    from registrations where participant_id = p_participant;
  perform 1 from payments where registration_id = any(registration_ids) for update;
  select coalesce(array_agg(id), array[]::uuid[]),
         coalesce(array_agg(gateway_order_id) filter (where gateway_order_id is not null), array[]::text[]),
         coalesce(array_agg(gateway_payment_id) filter (where gateway_payment_id is not null), array[]::text[])
    into payment_ids, gateway_order_ids, gateway_payment_ids
    from payments where registration_id = any(registration_ids);
  select coalesce(array_agg(id), array[]::uuid[]), coalesce(array_agg(storage_path), array[]::text[])
    into proof_ids, proof_paths from payment_proofs where payment_id = any(payment_ids);
  select coalesce(array_agg(certificate_code), array[]::text[])
    into certificate_codes from certificates where registration_id = any(registration_ids);
  select count(*)::integer into referral_count from referral_redemptions where participant_id = p_participant;

  update referral_codes c
  set purged_uses = c.purged_uses + redemptions.uses
  from (
    select referral_code_id, count(*)::integer as uses
    from referral_redemptions where participant_id = p_participant
    group by referral_code_id
  ) redemptions
  where c.id = redemptions.referral_code_id;

  insert into participant_purge_storage_cleanup (object_path)
  select unnest(proof_paths)
  on conflict (object_path) do nothing;

  perform set_config('app.participant_purge', 'on', true);
  delete from notifications where registration_id = any(registration_ids);
  get diagnostics notification_count = row_count;
  delete from attendance where registration_id = any(registration_ids);
  delete from certificates where registration_id = any(registration_ids);
  get diagnostics certificate_count = row_count;
  delete from payment_proofs where payment_id = any(payment_ids);
  get diagnostics proof_count = row_count;
  delete from refunds where payment_id = any(payment_ids);
  delete from payment_events where payment_id = any(payment_ids);
  delete from payments where id = any(payment_ids);
  get diagnostics payment_count = row_count;
  delete from referral_redemptions where participant_id = p_participant;
  delete from registration_history where registration_id = any(registration_ids);
  delete from payment_webhooks
  where payload #>> '{payload,payment,entity,order_id}' = any(gateway_order_ids)
     or payload #>> '{payload,payment,entity,id}' = any(gateway_payment_ids);
  -- Remove entity-linked audit payloads; the final audit entry contains aggregate counts only.
  delete from audit_logs
  where (entity_type = 'participant' and entity_id = p_participant::text)
     or (entity_type = 'registration' and (entity_id = any(registration_ids::text[]) or entity_id = any(registration_references)))
     or (entity_type = 'payment' and entity_id = any(payment_ids::text[]))
     or (entity_type = 'payment_proof' and entity_id = any(proof_ids::text[]))
     or (entity_type = 'certificate' and entity_id = any(certificate_codes));
  delete from registrations where id = any(registration_ids);
  get diagnostics registration_count = row_count;
  delete from participants where id = p_participant;
  perform set_config('app.participant_purge', 'off', true);

  insert into audit_logs (actor_id, action, entity_type, entity_id, after)
  values (p_actor, 'participant.permanently_deleted', 'participant_purge', null,
    jsonb_build_object(
      'registrations', registration_count,
      'payments', payment_count,
      'payment_proofs', proof_count,
      'certificates', certificate_count,
      'notifications', notification_count,
      'referral_redemptions', referral_count
    ));

  return jsonb_build_object(
    'registrations', registration_count,
    'payments', payment_count,
    'payment_proofs', proof_count,
    'certificates', certificate_count,
    'notifications', notification_count,
    'referral_redemptions', referral_count,
    'proof_paths', proof_paths
  );
exception when others then
  perform set_config('app.participant_purge', 'off', true);
  raise;
end $$;

revoke all on function purge_participant_records(uuid,uuid) from public, anon, authenticated;
grant execute on function purge_participant_records(uuid,uuid) to service_role;

insert into permissions (code) values ('participants.delete') on conflict do nothing;
insert into role_permissions (role_code, permission_code)
values ('super_admin', 'participants.delete') on conflict do nothing;
