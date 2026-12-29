do $$
declare
  target_id uuid;
  target_event_id uuid;
begin
  select id, event_id into target_id, target_event_id
  from event_editions
  where is_featured
    and edition_number = 3
    and title ilike '%Edition 4%'
  for update;

  if target_id is not null then
    if exists (
      select 1
      from event_editions
      where event_id = target_event_id
        and edition_number = 4
        and id <> target_id
    ) then
      raise notice 'Skipped featured edition renumbering: Edition 4 already exists for this event';
    else
      update event_editions
      set edition_number = 4
      where id = target_id;
    end if;
  end if;
end
$$;
