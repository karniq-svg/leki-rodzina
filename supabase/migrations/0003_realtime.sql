-- Live updates between phones: publish family tables to Supabase Realtime (skipped where it does not exist, e.g. tests).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      members, children, medications, schedules, dose_events, prn_doses, cabinet_items;
  end if;
end $$;
