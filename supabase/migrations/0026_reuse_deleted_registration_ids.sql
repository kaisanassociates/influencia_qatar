-- Registration IDs use the lowest unassigned numeric suffix for the active prefix.
-- Locking the settings row serializes allocations through the registration RPC.
create or replace function gen_registration_reference(p_code text) returns text
language plpgsql set search_path = public, extensions as $$
declare
  settings jsonb;
  id_prefix text;
  digit_count text;
  id_number numeric;
begin
  select value into settings
  from site_settings
  where key = 'registration_reference'
  for update;

  if not found then
    raise exception 'registration_reference_settings_missing' using errcode = 'P0001';
  end if;

  id_prefix := settings->>'prefix';
  digit_count := settings->>'digits';
  if id_prefix is null or length(id_prefix) not between 2 and 24
     or id_prefix !~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'
     or digit_count is null or digit_count !~ '^[1-9]$' then
    raise exception 'registration_reference_settings_invalid' using errcode = 'P0001';
  end if;

  with used_numbers as (
    select distinct substr(r.reference, length(id_prefix) + 1)::numeric as number
    from registrations r
    where left(r.reference, length(id_prefix)) = id_prefix
      and substr(r.reference, length(id_prefix) + 1) ~ '^[0-9]+$'
  ),
  ranked_numbers as (
    select number, row_number() over (order by number) as expected
    from used_numbers
  )
  select coalesce(
    (select min(expected) from ranked_numbers where number <> expected),
    (select coalesce(max(number), 0) + 1 from used_numbers)
  )
  into id_number;

  return id_prefix || lpad(id_number::text, digit_count::integer, '0');
end $$;

revoke all on function gen_registration_reference(text) from public, anon, authenticated;
grant execute on function gen_registration_reference(text) to service_role;
