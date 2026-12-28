-- Ordered registration IDs use the requested IRGQA27NNN format.
create sequence registration_reference_seq;

select setval(
  'registration_reference_seq',
  coalesce(max((substring(reference from '^IRGQA27([0-9]+)$'))::bigint), 0) + 1,
  false
)
from registrations;

create or replace function gen_registration_reference(p_code text) returns text
language plpgsql set search_path = public, extensions as $$
begin
  return 'IRGQA27' || lpad(nextval('registration_reference_seq')::text, 3, '0');
end $$;
revoke all on function gen_registration_reference(text) from public, anon, authenticated;

create table referral_codes (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references event_editions(id) on delete cascade,
  code text not null check (code = upper(code) and code ~ '^[A-Z0-9][A-Z0-9-]{2,31}$'),
  offer_amount numeric(12,2) not null check (offer_amount > 0),
  max_uses int not null check (max_uses between 1 and 1000000),
  active boolean not null default true,
  created_by uuid references admin_users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (edition_id, code)
);
create index referral_codes_edition_idx on referral_codes (edition_id, active);

create table referral_redemptions (
  id uuid primary key default gen_random_uuid(),
  referral_code_id uuid not null references referral_codes(id) on delete restrict,
  participant_id uuid not null references participants(id) on delete restrict,
  registration_id uuid not null unique references registrations(id) on delete restrict,
  discount_amount numeric(12,2) not null check (discount_amount > 0),
  created_at timestamptz not null default now(),
  unique (referral_code_id, participant_id)
);
create index referral_redemptions_code_idx on referral_redemptions (referral_code_id);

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
  if used_count >= offer.max_uses then raise exception 'referral_code_exhausted' using errcode = 'P0001'; end if;
  if exists (select 1 from referral_redemptions where referral_code_id = offer.id and participant_id = new.participant_id) then
    raise exception 'referral_already_used' using errcode = 'P0001';
  end if;

  insert into referral_redemptions (referral_code_id, participant_id, registration_id, discount_amount)
  values (offer.id, new.participant_id, new.id, offer.offer_amount);
  return new;
end $$;
create trigger t_registration_referral after insert on registrations
  for each row execute function redeem_registration_referral();
revoke all on function redeem_registration_referral() from public, anon, authenticated;
grant execute on function redeem_registration_referral() to service_role;

create trigger referral_redemptions_immutable before update or delete on referral_redemptions
  for each row execute function forbid_mutation();

alter table referral_codes enable row level security;
alter table referral_redemptions enable row level security;
revoke all on referral_codes, referral_redemptions from anon, authenticated;
grant select, insert on referral_codes, referral_redemptions to service_role;
revoke all on sequence registration_reference_seq from anon, authenticated;
grant usage, select on sequence registration_reference_seq to service_role;
