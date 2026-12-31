create table registration_reference_settings (
  edition_id uuid primary key references event_editions(id) on delete cascade,
  prefix text not null check (length(prefix) between 2 and 24 and prefix ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'),
  digits integer not null check (digits between 1 and 9),
  updated_at timestamptz not null default now()
);
alter table registration_reference_settings enable row level security;
revoke all on registration_reference_settings from public, anon, authenticated;
grant select, insert, update, delete on registration_reference_settings to service_role;
create trigger t_upd before update on registration_reference_settings
  for each row execute function set_updated_at();

insert into registration_reference_settings (edition_id, prefix, digits)
select
  edition.id,
  case
    when upper(trim(coalesce(settings.value->>'prefix', ''))) ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'
      and length(trim(settings.value->>'prefix')) between 2 and 24
    then upper(trim(settings.value->>'prefix'))
    else 'IRGQA27'
  end,
  case when settings.value->>'digits' ~ '^[1-9]$' then (settings.value->>'digits')::integer else 3 end
from event_editions edition
left join site_settings settings on settings.key = 'registration_reference'
on conflict (edition_id) do nothing;

create or replace function seed_registration_reference_settings()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  settings jsonb;
  id_prefix text;
  digit_count integer;
begin
  select value into settings from site_settings where key = 'registration_reference';
  id_prefix := upper(trim(coalesce(settings->>'prefix', '')));
  if length(id_prefix) not between 2 and 24 or id_prefix !~ '^[A-Z0-9]+(-[A-Z0-9]+)*$' then
    id_prefix := 'IRGQA27';
  end if;
  if settings->>'digits' ~ '^[1-9]$' then
    digit_count := (settings->>'digits')::integer;
  else
    digit_count := 3;
  end if;
  insert into registration_reference_settings (edition_id, prefix, digits)
  values (new.id, id_prefix, digit_count)
  on conflict (edition_id) do nothing;
  return new;
end $$;
revoke all on function seed_registration_reference_settings() from public, anon, authenticated;
create trigger t_seed_registration_reference_settings after insert on event_editions
  for each row execute function seed_registration_reference_settings();

create or replace function gen_registration_reference(p_code text) returns text
language plpgsql set search_path = public, extensions as $$
declare
  target_edition uuid;
  id_prefix text;
  digit_count integer;
  settings jsonb;
  id_number numeric;
begin
  select id into target_edition from event_editions where code = p_code;
  if not found then raise exception 'edition_not_found' using errcode = 'P0001'; end if;

  select prefix, digits into id_prefix, digit_count
  from registration_reference_settings
  where edition_id = target_edition
  for update;

  if not found then
    select value into settings from site_settings where key = 'registration_reference' for update;
    id_prefix := upper(trim(coalesce(settings->>'prefix', '')));
    digit_count := case when settings->>'digits' ~ '^[1-9]$' then (settings->>'digits')::integer else null end;
  end if;
  if id_prefix is null or length(id_prefix) not between 2 and 24
     or id_prefix !~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'
     or digit_count is null or digit_count not between 1 and 9 then
    raise exception 'registration_reference_settings_invalid' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('registration-reference:' || id_prefix, 0));

  with used_numbers as (
    select distinct substr(registration.reference, length(id_prefix) + 1)::numeric as number
    from registrations registration
    where left(registration.reference, length(id_prefix)) = id_prefix
      and substr(registration.reference, length(id_prefix) + 1) ~ '^[0-9]+$'
  ),
  ranked_numbers as (
    select number, row_number() over (order by number) as expected
    from used_numbers
  )
  select coalesce(
    (select min(expected) from ranked_numbers where number <> expected),
    (select coalesce(max(number), 0) + 1 from used_numbers)
  ) into id_number;

  return id_prefix || lpad(id_number::text, digit_count, '0');
end $$;

revoke all on function gen_registration_reference(text) from public, anon, authenticated;
grant execute on function gen_registration_reference(text) to service_role;
