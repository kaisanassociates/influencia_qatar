alter table participants alter column email drop not null;
alter table participants alter column mobile drop not null;
alter table participants
  add constraint participants_email_not_empty check (email is null or email::text <> ''),
  add constraint participants_email_or_mobile check (email is not null or mobile is not null);

alter table registrations alter column category type text using category::text;
alter table registrations alter column category drop not null;

create or replace function register_for_edition(p_edition_code text, p_data jsonb)
returns table (registration_id uuid, reference text)
language plpgsql security definer set search_path = public as $$
declare ed event_editions; pid uuid; rid uuid; ref text; tries int := 0;
  participant_email text := nullif(p_data->>'email','');
  participant_mobile text := nullif(p_data->>'mobile','');
begin
  select * into ed from event_editions where code = p_edition_code;
  if not found then raise exception 'edition_not_found' using errcode = 'P0001'; end if;
  if not ed.registration_open or ed.status in ('draft','completed','archived') then
    raise exception 'registration_closed' using errcode = 'P0001'; end if;
  if ed.registration_deadline is not null and now() > ed.registration_deadline then
    raise exception 'deadline_passed' using errcode = 'P0001'; end if;

  if participant_email is null then
    perform pg_advisory_xact_lock(hashtextextended('registration-mobile:' || participant_mobile, 0));
    select id into pid from participants where mobile = participant_mobile order by created_at, id limit 1 for update;
    if pid is null then
      insert into participants (full_name,email,mobile,whatsapp,organization,designation,department,city)
      values (p_data->>'full_name', null, participant_mobile, nullif(p_data->>'whatsapp',''),
              nullif(p_data->>'organization',''), nullif(p_data->>'designation',''), nullif(p_data->>'department',''), nullif(p_data->>'city',''))
      returning id into pid;
    else
      update participants set
        full_name = p_data->>'full_name', mobile = participant_mobile,
        whatsapp = coalesce(nullif(p_data->>'whatsapp',''), participants.whatsapp),
        organization = coalesce(nullif(p_data->>'organization',''), participants.organization),
        designation = coalesce(nullif(p_data->>'designation',''), participants.designation),
        department = coalesce(nullif(p_data->>'department',''), participants.department),
        city = coalesce(nullif(p_data->>'city',''), participants.city)
      where id = pid;
    end if;
  else
    insert into participants (full_name,email,mobile,whatsapp,organization,designation,department,city)
    values (p_data->>'full_name', participant_email, participant_mobile, nullif(p_data->>'whatsapp',''),
            nullif(p_data->>'organization',''), nullif(p_data->>'designation',''), nullif(p_data->>'department',''), nullif(p_data->>'city',''))
    on conflict (email) do update set
      full_name = excluded.full_name, mobile = coalesce(excluded.mobile, participants.mobile),
      whatsapp = coalesce(excluded.whatsapp, participants.whatsapp),
      organization = coalesce(excluded.organization, participants.organization),
      designation = coalesce(excluded.designation, participants.designation),
      department = coalesce(excluded.department, participants.department),
      city = coalesce(excluded.city, participants.city)
    returning id into pid;
  end if;

  if exists (select 1 from registrations r where r.edition_id = ed.id and r.participant_id = pid) then
    raise exception 'duplicate_registration' using errcode = 'P0001'; end if;

  loop
    ref := gen_registration_reference(ed.code);
    begin
      insert into registrations (edition_id,participant_id,reference,category,previous_participation,
                                 consent_at,status,details_snapshot)
      values (ed.id, pid, ref, nullif(p_data->>'category',''),
              coalesce((p_data->>'previous_participation')::boolean,false), now(),
              'payment_pending', p_data)
      returning id into rid;
      exit;
    exception when unique_violation then
      if exists (select 1 from registrations r where r.edition_id = ed.id and r.participant_id = pid) then
        raise exception 'duplicate_registration' using errcode = 'P0001'; end if;
      tries := tries + 1; if tries > 5 then raise; end if;
    end;
  end loop;

  insert into registration_history (registration_id, from_status, to_status, note)
  values (rid, null, 'payment_pending', 'registered');
  return query select rid, ref;
end $$;
