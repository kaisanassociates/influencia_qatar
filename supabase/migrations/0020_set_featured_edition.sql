create or replace function set_featured_edition(p_edition_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare target_status edition_status;
begin
  select status into target_status
  from event_editions
  where id = p_edition_id
  for update;

  if not found then
    raise exception 'edition_not_found' using errcode = 'P0001';
  end if;
  if target_status not in ('upcoming', 'active') then
    raise exception 'edition_not_ready' using errcode = 'P0001';
  end if;

  update event_editions set is_featured = false where is_featured and id <> p_edition_id;
  update event_editions set is_featured = true where id = p_edition_id;
end
$$;

revoke all on function set_featured_edition(uuid) from public, anon, authenticated;
grant execute on function set_featured_edition(uuid) to service_role;
