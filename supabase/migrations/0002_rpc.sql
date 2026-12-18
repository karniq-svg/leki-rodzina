-- Leki dziecka: functions called by the app. Errors are raised with short codes
-- (already_member, invalid_code, not_member, not_allowed, invalid_times) that the app maps to Polish messages.

create function public.create_family(p_display_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_family uuid;
begin
  if auth.uid() is null then raise exception 'not_allowed'; end if;
  if exists (select 1 from members where user_id = auth.uid()) then raise exception 'already_member'; end if;
  insert into families default values returning id into v_family;
  insert into members (family_id, user_id, display_name) values (v_family, auth.uid(), trim(p_display_name));
  return v_family;
end $$;

create function public.create_invite() returns table (code text, expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  v_family uuid := public.my_family_id();
  v_code text;
begin
  if v_family is null then raise exception 'not_member'; end if;
  delete from invites where invites.expires_at < now();
  loop
    v_code := lpad((floor(random() * 1000000))::int::text, 6, '0');
    exit when not exists (select 1 from invites i where i.code = v_code);
  end loop;
  insert into invites (family_id, code, expires_at, created_by)
  values (v_family, v_code, now() + interval '24 hours', public.my_member_id());
  return query select v_code, now() + interval '24 hours';
end $$;

create function public.join_family(p_code text, p_display_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_family uuid;
begin
  if auth.uid() is null then raise exception 'not_allowed'; end if;
  if exists (select 1 from members where user_id = auth.uid()) then raise exception 'already_member'; end if;
  delete from invites where code = trim(p_code) and expires_at > now() returning family_id into v_family;
  if v_family is null then raise exception 'invalid_code'; end if;
  insert into members (family_id, user_id, display_name) values (v_family, auth.uid(), trim(p_display_name));
  return v_family;
end $$;

create function public.remove_member(p_member_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from members where id = p_member_id and family_id = public.my_family_id();
  if not found then raise exception 'not_allowed'; end if;
end $$;

create function public.replace_schedule(
  p_medication_id uuid, p_times text[], p_weekdays smallint[], p_start_date date, p_end_date date
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_family uuid := public.my_family_id();
  v_had_plan boolean;
  v_from timestamptz;
  v_id uuid;
begin
  if not exists (select 1 from medications where id = p_medication_id and family_id = v_family) then
    raise exception 'not_allowed';
  end if;
  if p_times is null or cardinality(p_times) = 0
     or exists (select 1 from unnest(p_times) t where t !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') then
    raise exception 'invalid_times';
  end if;
  -- serialise concurrent edits of the same medication
  perform 1 from medications where id = p_medication_id for update;
  v_had_plan := exists (select 1 from schedules where medication_id = p_medication_id);
  v_from := case when v_had_plan then now()
                 else (p_start_date::timestamp at time zone 'Europe/Warsaw') end;
  update schedules set valid_to = now() where medication_id = p_medication_id and valid_to is null;
  insert into schedules (family_id, medication_id, times, weekdays, start_date, end_date, valid_from)
  values (v_family, p_medication_id, (select array_agg(distinct t order by t) from unnest(p_times) t),
          p_weekdays, p_start_date, p_end_date, v_from)
  returning id into v_id;
  return v_id;
end $$;

create function public.end_medication(p_medication_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update medications set ended_at = now() where id = p_medication_id and family_id = public.my_family_id();
  if not found then raise exception 'not_allowed'; end if;
  update schedules set valid_to = now() where medication_id = p_medication_id and valid_to is null;
end $$;

revoke execute on function public.create_family(text), public.create_invite(), public.join_family(text, text),
  public.remove_member(uuid), public.replace_schedule(uuid, text[], smallint[], date, date),
  public.end_medication(uuid) from public, anon;
grant execute on function public.create_family(text), public.create_invite(), public.join_family(text, text),
  public.remove_member(uuid), public.replace_schedule(uuid, text[], smallint[], date, date),
  public.end_medication(uuid) to authenticated;
