-- Run after migrations + seed on a scratch DB.
\set ON_ERROR_STOP off
update event_editions set capacity = 2, status = 'active', registration_open = true,
  starts_at = now() - interval '1 hour', ends_at = now() + interval '1 day', registration_deadline = null
where code = 'INF3';
update payment_settings set enabled = true, fee_amount = 1000, currency = 'INR'
where method_code = 'upi' and edition_id = (select id from event_editions where code = 'INF3');

insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000101'),
  ('00000000-0000-4000-8000-000000000102')
on conflict do nothing;
insert into admin_users (id, auth_user_id, role_code, display_name) values
  ('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000101','super_admin','Scope Test Super'),
  ('00000000-0000-4000-8000-000000000202','00000000-0000-4000-8000-000000000102','finance_admin','Scope Test Finance')
on conflict do nothing;

set role service_role;
select set_admin_access_scope(
  '00000000-0000-4000-8000-000000000202', 'finance_admin', true,
  array[(select id from event_editions where code = 'INF3')]
);
select 'PASS finance admin is assigned to selected edition'
where (select count(*) from admin_edition_assignments
  where admin_user_id = '00000000-0000-4000-8000-000000000202'
    and edition_id = (select id from event_editions where code = 'INF3')) = 1;
do $$ begin
  perform set_admin_access_scope('00000000-0000-4000-8000-000000000202','finance_admin',true,'{}');
  raise notice 'FAIL finance admin accepted without an edition';
exception when others then
  if sqlerrm like '%edition_assignment_required%' then raise notice 'PASS non-super admin requires an edition'; else raise; end if;
end $$;

select registration_id as rid1 from register_for_edition('INF3','{"full_name":"Advance One","email":"advance-one@example.test","mobile":"+919000000021","category":"student"}') \gset
select record_registration_advance(:'rid1',1000,300,'INR','ADV-ONE','First advance','00000000-0000-4000-8000-000000000202') as due1 \gset
select 'PASS advance records the remaining balance' where :'due1'::numeric = 700;
select 'PASS advance keeps registration pending and holds one seat'
where (select status = 'payment_pending' and seat_held from registrations where id = :'rid1');
select create_payment(:'rid1','upi',700) as pid1 \gset
select 'PASS checkout amount is the remaining balance' where (select amount = 700 from payments where id = :'pid1');
do $$ begin
  perform confirm_registration(
    (select id from registrations r join participants p on p.id = r.participant_id where p.email = 'advance-one@example.test'),
    '00000000-0000-4000-8000-000000000201'
  );
  raise notice 'FAIL registration confirmed with an outstanding balance';
exception when others then
  if sqlerrm like '%balance_due%' then raise notice 'PASS approval blocked while balance remains'; else raise; end if;
end $$;

select registration_id as rid2 from register_for_edition('INF3','{"full_name":"Advance Two","email":"advance-two@example.test","mobile":"+919000000022","category":"student"}') \gset
select record_registration_advance(:'rid2',1000,1000,'INR',null,'Paid in full','00000000-0000-4000-8000-000000000202') as due2 \gset
select 'PASS full advance has no balance due' where :'due2'::numeric = 0;
select 'PASS full advance does not confirm participant' where (select status = 'payment_pending' from registrations where id = :'rid2');
select 'PASS full advance holds a seat' where (select seat_held from registrations where id = :'rid2');
select confirm_registration(:'rid2','00000000-0000-4000-8000-000000000201');
select 'PASS fully paid held registration can be confirmed'
where (select status = 'confirmed' and not seat_held from registrations where id = :'rid2');

do $$ begin
  perform register_for_edition('INF3','{"full_name":"At Capacity","email":"advance-three@example.test","mobile":"+919000000023","category":"student"}');
  raise notice 'FAIL new registration exceeded capacity';
exception when others then
  if sqlerrm like '%capacity_reached%' then raise notice 'PASS capacity check includes confirmed seats and advance holds'; else raise; end if;
end $$;
