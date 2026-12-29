insert into site_settings (key, value, is_public)
values ('registration_reference', '{"prefix":"IRGQA27","digits":3}'::jsonb, false)
on conflict (key) do update set is_public = false;

create or replace function gen_registration_reference(p_code text) returns text
language plpgsql set search_path = public, extensions as $$
declare
  settings jsonb;
  id_prefix text;
  digit_count text;
begin
  select value into settings
  from site_settings
  where key = 'registration_reference';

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

  return id_prefix || lpad(nextval('registration_reference_seq')::text, digit_count::integer, '0');
end $$;

revoke all on function gen_registration_reference(text) from public, anon, authenticated;
grant execute on function gen_registration_reference(text) to service_role;
