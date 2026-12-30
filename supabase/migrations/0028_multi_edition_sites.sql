alter table event_editions
  add column if not exists public_name text,
  add column if not exists public_slug text,
  add column if not exists public_order integer not null default 0,
  add column if not exists public_active boolean not null default false,
  add column if not exists site_config jsonb not null default '{}';

create table if not exists event_edition_site_drafts (
  edition_id uuid primary key references event_editions(id) on delete cascade,
  config jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

alter table event_edition_site_drafts enable row level security;
drop policy if exists admin_edition_site_drafts on event_edition_site_drafts;
create policy admin_edition_site_drafts on event_edition_site_drafts
  for all using (private.has_permission('events.manage')) with check (private.has_permission('events.manage'));

update event_editions
set public_name = title,
    public_slug = lower(code),
    public_order = edition_number,
    public_active = status in ('upcoming', 'active') or is_featured,
    site_config = jsonb_build_object(
      'branding', coalesce((select value from site_settings where key = 'branding'), '{}'::jsonb),
      'registration_form', coalesce((select value from site_settings where key = 'registration_form'), '{}'::jsonb),
      'contacts', coalesce((select value from site_settings where key = 'contacts'), '{}'::jsonb),
      'display', coalesce((select value from site_settings where key = 'display'), '{}'::jsonb),
      'programme', coalesce((select value from site_settings where key = 'programme'), '{}'::jsonb),
      'theme', jsonb_build_object(
        'primary', '#c8102e',
        'secondary', '#a50d26',
        'deep', '#2b0a10',
        'surface', '#fff1f3',
        'text', '#2b0a10',
        'accent', '#c8102e',
        'gradient_start', '#8e0b20',
        'gradient_end', '#c8102e'
      ),
      'pattern', jsonb_build_object('type', 'flag-edge', 'color', '#c8102e', 'size', 24)
    );

alter table event_editions
  alter column public_name set not null,
  alter column public_slug set not null;

alter table event_editions
  add constraint event_editions_public_slug_check
    check (public_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  add constraint event_editions_public_order_check
    check (public_order between -10000 and 10000);

create unique index event_editions_public_slug_uidx on event_editions (public_slug);
create index event_editions_public_active_order_idx on event_editions (public_order, edition_number)
  where public_active;

-- Existing homepage/media content starts as an independent copy for each existing edition.
insert into homepage_sections (edition_id, type, sort_order, status, content)
select e.id, s.type, s.sort_order, s.status, s.content
from event_editions e
cross join homepage_sections s
where s.edition_id is null;

insert into media_videos (edition_id, category_id, source, url, storage_path, thumbnail_path, title, description, featured, sort_order, status)
select e.id, v.category_id, v.source, v.url, v.storage_path, v.thumbnail_path, v.title, v.description, v.featured, v.sort_order, v.status
from event_editions e
cross join media_videos v
where v.edition_id is null;

insert into testimonials (edition_id, name, designation, organization, photo_path, feedback, video_url, rating, featured, status)
select e.id, t.name, t.designation, t.organization, t.photo_path, t.feedback, t.video_url, t.rating, t.featured, t.status
from event_editions e
cross join testimonials t
where t.edition_id is null;

revoke select on event_editions from anon, authenticated;
grant select (id, event_id, edition_number, code, title, subtitle, starts_at, ends_at, timezone, venue_name, venue_city,
              venue_address, status, is_featured, capacity, waitlist_enabled, registration_open, registration_deadline,
              attendance_rule, cta_config, seo, created_at, updated_at, public_name, public_slug, public_order,
              public_active, site_config)
  on event_editions to anon, authenticated;

grant select on event_edition_site_drafts to authenticated;
revoke all on event_edition_site_drafts from anon;

create or replace function copy_edition_site_content(p_source uuid, p_target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_source = p_target or not exists (select 1 from event_editions where id = p_source)
    or not exists (select 1 from event_editions where id = p_target) then
    raise exception 'invalid_edition_copy' using errcode = 'P0001';
  end if;

  update event_editions target
  set site_config = source.site_config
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
