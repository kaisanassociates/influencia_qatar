\set ON_ERROR_STOP off
insert into event_editions (event_id, edition_number, code, title, status, capacity)
select id, (select max(edition_number) + 1 from event_editions where event_id = events.id),
  'SMOKE-ID', 'Registration ID smoke edition', 'draft', 0
from events where slug = 'influencia';

update registration_reference_settings
set prefix = 'SMOKE4', digits = 4
where edition_id = (select id from event_editions where code = 'INF3');
update registration_reference_settings
set prefix = 'SMOKE5', digits = 2
where edition_id = (select id from event_editions where code = 'SMOKE-ID');

select 'PASS existing edition has its own prefix and digit width'
where gen_registration_reference('INF3') = 'SMOKE40001';
select 'PASS new edition has an independent prefix and digit width'
where gen_registration_reference('SMOKE-ID') = 'SMOKE501';
select 'PASS a newly created edition receives a default format'
where exists (select 1 from registration_reference_settings
  where edition_id = (select id from event_editions where code = 'SMOKE-ID'));
delete from event_editions where code = 'SMOKE-ID';
