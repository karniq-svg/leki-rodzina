-- A recorded dose keeps the amount it was given with: editing the medicine later must not rewrite history.
alter table dose_events add column dose text;

create function public.dose_events_snapshot() returns trigger
language plpgsql set search_path = public as $$
begin
  select m.dose into new.dose from medications m where m.id = new.medication_id;
  return new;
end $$;

create trigger dose_events_snapshot before insert on dose_events
  for each row execute function public.dose_events_snapshot();
