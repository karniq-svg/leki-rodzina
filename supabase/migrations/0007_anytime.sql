-- A plan can be due "any time of the day": times stays empty, one dose per covered day,
-- with an optional reminder hour (HH:MM, Europe/Warsaw) if it is still not given.
alter table schedules
  add column anytime boolean not null default false,
  add column remind_at text check (remind_at ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

-- replace_schedule gains the two any-time fields (defaults keep the old 5-argument call working).
drop function public.replace_schedule(uuid, text[], smallint[], date, date);
create function public.replace_schedule(
  p_medication_id uuid, p_times text[], p_weekdays smallint[], p_start_date date, p_end_date date,
  p_anytime boolean default false, p_remind_at text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_family uuid := public.my_family_id();
  v_had_plan boolean;
  v_from timestamptz;
  v_id uuid;
begin
  -- lock the medication row: serialises concurrent edits of the same plan
  perform 1 from medications where id = p_medication_id and family_id = v_family and ended_at is null for update;
  if not found then raise exception 'not_allowed'; end if;
  if coalesce(p_anytime, false) then
    if p_times is not null and cardinality(p_times) > 0 then raise exception 'invalid_times'; end if;
    if p_remind_at is not null and p_remind_at !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'invalid_times'; end if;
  else
    if p_remind_at is not null then raise exception 'invalid_times'; end if;
    if p_times is null or cardinality(p_times) = 0
       or exists (select 1 from unnest(p_times) t where t !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') then
      raise exception 'invalid_times';
    end if;
  end if;
  if p_weekdays is not null and (cardinality(p_weekdays) = 0
     or exists (select 1 from unnest(p_weekdays) d where d not between 1 and 7)) then
    raise exception 'invalid_weekdays';
  end if;
  if p_start_date is null or (p_end_date is not null and p_end_date < p_start_date) then
    raise exception 'invalid_dates';
  end if;
  v_had_plan := exists (select 1 from schedules where medication_id = p_medication_id);
  v_from := case when v_had_plan then now()
                 else (p_start_date::timestamp at time zone 'Europe/Warsaw') end;
  update schedules set valid_to = now() where medication_id = p_medication_id and valid_to is null;
  insert into schedules (family_id, medication_id, times, weekdays, start_date, end_date, valid_from, anytime, remind_at)
  values (v_family, p_medication_id,
          coalesce((select array_agg(distinct t order by t) from unnest(p_times) t), '{}'),
          (select array_agg(distinct d order by d) from unnest(p_weekdays) d), p_start_date, p_end_date, v_from,
          coalesce(p_anytime, false), p_remind_at)
  returning id into v_id;
  return v_id;
end $$;

revoke execute on function public.replace_schedule(uuid, text[], smallint[], date, date, boolean, text) from public, anon;
grant execute on function public.replace_schedule(uuid, text[], smallint[], date, date, boolean, text) to authenticated;
