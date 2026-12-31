update storage.buckets
set allowed_mime_types = array_append(coalesce(allowed_mime_types, array[]::text[]), 'application/pdf')
where id = 'public-media'
  and not ('application/pdf' = any(coalesce(allowed_mime_types, array[]::text[])));

create or replace function copy_edition_site_content(p_source uuid, p_target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_source = p_target or not exists (select 1 from event_editions where id = p_source)
    or not exists (select 1 from event_editions where id = p_target) then
    raise exception 'invalid_edition_copy' using errcode = 'P0001';
  end if;

  update event_editions target
  set site_config = case
    when jsonb_typeof(source.site_config) = 'object' then source.site_config - 'brochure_path'
    else source.site_config
  end
  from event_editions source
  where source.id = p_source and target.id = p_target;

  insert into homepage_sections (edition_id, type, sort_order, status, content)
  select p_target, type, sort_order, status, content
  from homepage_sections where edition_id = p_source;

  insert into media_videos (edition_id, category_id, source, url, storage_path, thumbnail_path, title, description, featured, sort_order, status)
  select p_target, category_id, source, url, storage_path, thumbnail_path, title, description, featured, sort_order, status
  from media_videos where edition_id = p_source;

  insert into testimonials (edition_id, name, designation, organization, photo_path, feedback, video_url, rating, featured, status)
  select p_target, name, designation, organization, photo_path, feedback, video_url, rating, featured, status
  from testimonials where edition_id = p_source;

  insert into media_gallery (edition_id, category_id, storage_path, caption, sort_order, featured, status)
  select p_target, category_id, storage_path, caption, sort_order, featured, status
  from media_gallery where edition_id = p_source;
end
$$;

revoke all on function copy_edition_site_content(uuid, uuid) from public, anon, authenticated;
grant execute on function copy_edition_site_content(uuid, uuid) to service_role;
