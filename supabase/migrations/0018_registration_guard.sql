create or replace function enforce_registration_window() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ed event_editions;
  event_end timestamptz;
begin
  select * into ed from event_editions where id = new.edition_id for share;
  if not found then raise exception 'edition_not_found' using errcode = 'P0001'; end if;
  if not ed.registration_open or ed.status in ('draft','completed','archived') then
    raise exception 'registration_closed' using errcode = 'P0001';
  end if;
  if ed.registration_deadline is not null and now() > ed.registration_deadline then
    raise exception 'deadline_passed' using errcode = 'P0001';
  end if;

  event_end := ed.ends_at;
  if event_end is null and ed.starts_at is not null then
    event_end := (date_trunc('day', ed.starts_at at time zone 'Asia/Kolkata') + interval '1 day' - interval '1 second') at time zone 'Asia/Kolkata';
  end if;
  if event_end is not null and now() > event_end then
    raise exception 'event_ended' using errcode = 'P0001';
  end if;

  if not exists (
    select 1 from content_pages
    where slug = 'privacy' and status = 'published' and length(trim(body)) > 200
  ) or not exists (
    select 1 from content_pages
    where slug = 'terms' and status = 'published' and length(trim(body)) > 200
  ) then
    raise exception 'legal_pages_required' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger t_registration_window
  before insert on registrations
  for each row execute function enforce_registration_window();

revoke all on function enforce_registration_window() from public, anon, authenticated;
