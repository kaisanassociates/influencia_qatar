create or replace function apply_referral_code_to_registration(p_registration uuid, p_code text)
returns table (applied_code text, discount_amount numeric)
language plpgsql security definer set search_path = public as $$
declare
  reg registrations;
  offer referral_codes;
  entered_code text;
  used_count bigint;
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

  insert into referral_redemptions (referral_code_id, participant_id, registration_id, discount_amount)
  values (offer.id, reg.participant_id, reg.id, offer.offer_amount);

  return query select offer.code, offer.offer_amount;
end $$;

revoke all on function apply_referral_code_to_registration(uuid, text) from public, anon, authenticated;
grant execute on function apply_referral_code_to_registration(uuid, text) to service_role;

create or replace function enforce_referral_payment_quote() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  base_amount numeric;
  referral_amount numeric;
begin
  select settings.fee_amount, redemption.discount_amount
    into base_amount, referral_amount
  from registrations reg
  join payment_settings settings on settings.edition_id = reg.edition_id and settings.method_code = new.method_code
  left join referral_redemptions redemption on redemption.registration_id = reg.id
  where reg.id = new.registration_id;

  if found and referral_amount is not null
     and new.amount > greatest(0, base_amount - referral_amount) then
    raise exception 'payment_quote_changed' using errcode = 'P0001';
  end if;
  return new;
end $$;

revoke all on function enforce_referral_payment_quote() from public, anon, authenticated;
create trigger payments_referral_quote_guard
  before insert on payments
  for each row execute function enforce_referral_payment_quote();
