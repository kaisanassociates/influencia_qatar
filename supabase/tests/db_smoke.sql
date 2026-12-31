-- Run against a scratch DB after migrations. Prints PASS/FAIL lines.
\set ON_ERROR_STOP off
select 'PASS featured edition is numbered 4'
where exists (select 1 from event_editions where code='INF3' and edition_number=4 and is_featured);
insert into event_editions (event_id, edition_number, code, title, status, is_featured, capacity)
select ev.id, (select max(edition_number) + 1 from event_editions where event_id=ev.id),
  'SMOKEFEATURE', 'Smoke featured edition', 'upcoming', false, 0
from events ev where ev.slug='influencia';
set role service_role;
select set_featured_edition((select id from event_editions where code='SMOKEFEATURE'));
select 'PASS featured edition switched'
where exists (select 1 from event_editions where code='SMOKEFEATURE' and is_featured)
  and not exists (select 1 from event_editions where code='INF3' and is_featured);
select set_featured_edition((select id from event_editions where code='INF3'));
reset role;
delete from event_editions where code='SMOKEFEATURE';
update event_editions set capacity = 1, status = 'active', registration_open = true,
  starts_at = now() - interval '1 hour', ends_at = now() + interval '1 day', registration_deadline = null
where code='INF3';
insert into content_pages (slug, title, body, status)
values ('privacy', 'Privacy Policy', repeat('x', 201), 'published'),
       ('terms', 'Terms', repeat('x', 201), 'published')
on conflict (slug) do update set body = excluded.body, status = excluded.status;
insert into referral_codes (edition_id,code,offer_amount,max_uses)
select id,'SMOKE27',100,1 from event_editions where code='INF3';
set role service_role;
select 'PASS register' where (select reference from register_for_edition('INF3',
  '{"full_name":"Test One","email":"a@example.test","mobile":"9000000001","category":"student","referral_code":"SMOKE27"}')) like 'IRGQA27%';
select 'PASS referral redeemed' where (select count(*) from referral_redemptions r
  join referral_codes c on c.id=r.referral_code_id where c.code='SMOKE27')=1;
do $$ begin
  perform register_for_edition('INF3','{"full_name":"Another One","email":"aa@example.test","mobile":"9000000003","category":"student","referral_code":"SMOKE27"}');
  raise notice 'FAIL referral use limit ignored';
exception when others then raise notice 'PASS referral use limit enforced: %', sqlerrm; end $$;
select 'PASS duplicate blocked' where not exists (select 1) and false;
do $$ begin
  perform register_for_edition('INF3','{"full_name":"Test One","email":"A@example.test","mobile":"9000000001","category":"student"}');
  raise notice 'FAIL duplicate not blocked';
exception when others then raise notice 'PASS duplicate blocked: %', sqlerrm; end $$;
do $$ begin
  perform register_for_edition('INF3','{"full_name":"Bad Cat","email":"c@example.test","mobile":"9","category":"nope"}');
  raise notice 'FAIL bad category accepted';
exception when others then raise notice 'PASS invalid category rejected'; end $$;
select register_for_edition('INF3','{"full_name":"Test Two","email":"b@example.test","mobile":"9000000002","category":"manager_leader"}') \gset
begin;
do $$ declare
  rid uuid;
  actor uuid;
  applied numeric;
  due numeric;
begin
  select r.id into rid from registrations r
    join participants p on p.id = r.participant_id where p.email = 'b@example.test';
  select id into actor from admin_users limit 1;
  insert into referral_codes (edition_id,code,offer_amount,max_uses)
    select edition_id,'SMOKEADV',200,1 from registrations where id=rid;
  if actor is not null then
    perform record_registration_advance(rid,2500,600,'INR',null,null,actor);
  else
    update registrations set agreed_total=2500,agreed_currency='INR' where id=rid;
  end if;
  select discount_amount into applied from apply_referral_code_to_registration(rid,'SMOKEADV');
  select greatest(0, r.agreed_total - coalesce((select sum(amount) from registration_advance_receipts where registration_id=rid),0) - applied)
    into due from registrations r where r.id=rid;
  if applied <> 200 then raise exception 'FAIL referral not applied to finance registration'; end if;
  if actor is not null and due <> 1700 then raise exception 'FAIL advance balance was not discounted'; end if;
  if actor is null and due <> 2300 then raise exception 'FAIL agreed-total balance was not discounted'; end if;
  raise notice 'PASS referral applied to finance registration; remaining balance %', due;
end $$;
rollback;
reset role;
select 'PASS pending not counted' where (select count(*) from registrations where status='confirmed')=0;
set role service_role;
do $$ declare r record; begin
  select id into r from registrations where participant_id=(select id from participants where email='a@example.test');
  raise notice 'first confirm -> %', confirm_registration(r.id, null);
  select id into r from registrations where participant_id=(select id from participants where email='b@example.test');
  begin perform confirm_registration(r.id, null); raise notice 'FAIL overbooked';
  exception when others then raise notice 'PASS capacity enforced: %', sqlerrm; end;
  begin update registrations set status='confirmed' where id=r.id; raise notice 'FAIL trigger bypass';
  exception when others then raise notice 'PASS trigger blocks direct update: %', sqlerrm; end;
end $$;
-- deadline
reset role;
update event_editions set registration_deadline = now() - interval '1 day';
set role service_role;
do $$ begin
  perform register_for_edition('INF3','{"full_name":"Late","email":"l@example.test","mobile":"9","category":"student"}');
  raise notice 'FAIL deadline ignored';
exception when others then raise notice 'PASS deadline enforced: %', sqlerrm; end $$;
reset role;
update event_editions set registration_deadline = null, ends_at = now() - interval '1 second' where code='INF3';
set role service_role;
do $$ begin
  perform register_for_edition('INF3','{"full_name":"Ended","email":"ended@example.test","mobile":"9000000004","category":"student"}');
  raise exception 'FAIL ended event accepted';
exception when others then
  if sqlerrm = 'event_ended' then raise notice 'PASS ended event registration blocked';
  else raise; end if;
end $$;
reset role;
update event_editions set ends_at = now() + interval '1 day' where code='INF3';
delete from content_pages where slug = 'terms';
set role service_role;
do $$ begin
  perform register_for_edition('INF3','{"full_name":"No Terms","email":"terms@example.test","mobile":"9000000005","category":"student"}');
  raise exception 'FAIL registration without terms accepted';
exception when others then
  if sqlerrm = 'legal_pages_required' then raise notice 'PASS registration blocked without legal pages';
  else raise; end if;
end $$;
-- anonymous access
set role anon;
do $$ begin perform 1 from participants limit 1; raise notice 'FAIL anon read participants'; exception when insufficient_privilege then raise notice 'PASS anon denied participants'; end $$;
do $$ begin perform register_for_edition('INF3','{}'); raise notice 'FAIL anon can call register'; exception when others then raise notice 'PASS anon cannot call register_for_edition'; end $$;
do $$ begin insert into audit_logs(action) values('x'); raise notice 'FAIL anon insert'; exception when others then raise notice 'PASS anon cannot write audit'; end $$;
-- authenticated non-admin
reset role; set role authenticated;
select 'PASS authenticated non-admin sees 0 payments' where (select count(*) from payments)=0;
select 'PASS authenticated non-admin sees 0 registrations' where (select count(*) from registrations)=0;
