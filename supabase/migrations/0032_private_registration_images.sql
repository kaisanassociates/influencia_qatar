do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'private-registration-images',
      'private-registration-images',
      false,
      5242880,
      array['image/jpeg','image/png','image/webp']
    )
    on conflict (id) do update set
      public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;

create or replace function queue_registration_image_cleanup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.participant_purge', true) = 'on' then
    insert into participant_purge_storage_cleanup (object_path)
    select 'registration-image:' || answer.path
    from jsonb_array_elements(coalesce(old.details_snapshot->'form_snapshot', '[]'::jsonb)) as field(value)
    cross join lateral (
      select old.details_snapshot->'custom_answers'->>(field.value->>'key') as path
    ) as answer
    where field.value->>'kind' = 'image_upload'
      and answer.path ~ '^[A-Za-z0-9_-]+/[0-9a-f-]{36}\.(jpg|png|webp)$'
    on conflict (object_path) do nothing;
  end if;
  return old;
end $$;
revoke all on function queue_registration_image_cleanup() from public, anon, authenticated;

create trigger t_registration_image_cleanup
  before delete on registrations
  for each row execute function queue_registration_image_cleanup();
