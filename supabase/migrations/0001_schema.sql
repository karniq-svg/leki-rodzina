-- Leki dziecka: tables and row level security.
-- Every family-owned row carries family_id, filled in automatically from the signed-in user.

create table families (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create table members (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  family_id uuid not null references families on delete cascade,
  user_id uuid not null unique references auth.users on delete cascade,
  display_name text not null check (length(display_name) between 1 and 30)
);

-- Helpers used by defaults and policies. security definer so they can read
-- members without recursing into members' own policies.
create function public.my_family_id() returns uuid
language sql stable security definer set search_path = public as $$
  select family_id from members where user_id = auth.uid()
$$;

create function public.my_member_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from members where user_id = auth.uid()
$$;

create table invites (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  family_id uuid not null default public.my_family_id() references families on delete cascade,
  code text not null unique,
  expires_at timestamptz not null,
  created_by uuid references members on delete set null
);

create table children (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  family_id uuid not null default public.my_family_id() references families on delete cascade,
  name text not null check (length(name) between 1 and 40),
  color text not null
);

create table cabinet_items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  family_id uuid not null default public.my_family_id() references families on delete cascade,
  name text not null check (length(name) >= 1),
  expires_on date not null,
  tags text[] not null default '{}',
  note text
);

create table medications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  family_id uuid not null default public.my_family_id() references families on delete cascade,
  child_id uuid not null references children on delete cascade,
  name text not null check (length(name) >= 1),
  kind text not null check (kind in ('lek', 'suplement')),
  dose text not null check (length(dose) >= 1),
  note text,
  cabinet_item_id uuid references cabinet_items on delete set null,
  is_prn boolean not null default false,
  min_interval_minutes int check (min_interval_minutes > 0),
  max_per_day int check (max_per_day > 0),
  ended_at timestamptz
);

create table schedules (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  family_id uuid not null default public.my_family_id() references families on delete cascade,
  medication_id uuid not null references medications on delete cascade,
  times text[] not null,
  weekdays smallint[],
  start_date date not null,
  end_date date,
  valid_from timestamptz not null,
  valid_to timestamptz
);
create index schedules_medication on schedules (medication_id);

create table dose_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  family_id uuid not null default public.my_family_id() references families on delete cascade,
  medication_id uuid not null references medications on delete cascade,
  scheduled_for timestamptz not null,
  status text not null check (status in ('given', 'skipped')),
  -- nullable so history survives removing a member
  by_member_id uuid default public.my_member_id() references members on delete set null,
  at timestamptz not null default now(),
  -- one record per planned dose: the database itself prevents a double dose
  unique (medication_id, scheduled_for)
);
create index dose_events_family_time on dose_events (family_id, scheduled_for);

create table prn_doses (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  family_id uuid not null default public.my_family_id() references families on delete cascade,
  child_id uuid not null references children on delete cascade,
  medication_id uuid references medications on delete set null,
  cabinet_item_id uuid references cabinet_items on delete set null,
  name text not null,
  dose text not null,
  given_at timestamptz not null,
  by_member_id uuid default public.my_member_id() references members on delete set null
);
create index prn_doses_family_time on prn_doses (family_id, given_at);

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  family_id uuid not null default public.my_family_id() references families on delete cascade,
  member_id uuid not null default public.my_member_id() references members on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null
);

-- Written only by the reminder function (service role): one row per notification ever sent.
create table sent_notifications (
  key text primary key,
  sent_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- policies
alter table families enable row level security;
alter table members enable row level security;
alter table invites enable row level security;
alter table children enable row level security;
alter table cabinet_items enable row level security;
alter table medications enable row level security;
alter table schedules enable row level security;
alter table dose_events enable row level security;
alter table prn_doses enable row level security;
alter table push_subscriptions enable row level security;
alter table sent_notifications enable row level security;

create policy families_select on families for select to authenticated using (id = public.my_family_id());

create policy members_select on members for select to authenticated using (family_id = public.my_family_id());
create policy members_update_self on members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy children_select on children for select to authenticated using (family_id = public.my_family_id());
create policy children_insert on children for insert to authenticated with check (family_id = public.my_family_id());
create policy children_update on children for update to authenticated
  using (family_id = public.my_family_id()) with check (family_id = public.my_family_id());

create policy cabinet_all on cabinet_items for all to authenticated
  using (family_id = public.my_family_id()) with check (family_id = public.my_family_id());

create policy medications_select on medications for select to authenticated using (family_id = public.my_family_id());
create policy medications_write on medications for insert to authenticated with check (
  family_id = public.my_family_id()
  and exists (select 1 from children c where c.id = child_id and c.family_id = public.my_family_id())
  and (cabinet_item_id is null or exists (select 1 from cabinet_items i where i.id = cabinet_item_id and i.family_id = public.my_family_id()))
);
create policy medications_update on medications for update to authenticated using (family_id = public.my_family_id()) with check (
  family_id = public.my_family_id()
  and exists (select 1 from children c where c.id = child_id and c.family_id = public.my_family_id())
  and (cabinet_item_id is null or exists (select 1 from cabinet_items i where i.id = cabinet_item_id and i.family_id = public.my_family_id()))
);

-- schedules are written only through replace_schedule / end_medication
create policy schedules_select on schedules for select to authenticated using (family_id = public.my_family_id());

create policy dose_events_select on dose_events for select to authenticated using (family_id = public.my_family_id());
create policy dose_events_insert on dose_events for insert to authenticated with check (
  family_id = public.my_family_id()
  and by_member_id = public.my_member_id()
  and exists (select 1 from medications m where m.id = medication_id and m.family_id = public.my_family_id())
);
create policy dose_events_undo on dose_events for delete to authenticated using (
  family_id = public.my_family_id() and by_member_id = public.my_member_id() and at > now() - interval '10 minutes'
);

create policy prn_select on prn_doses for select to authenticated using (family_id = public.my_family_id());
create policy prn_insert on prn_doses for insert to authenticated with check (
  family_id = public.my_family_id()
  and by_member_id = public.my_member_id()
  and exists (select 1 from children c where c.id = child_id and c.family_id = public.my_family_id())
  and (medication_id is null or exists (select 1 from medications m where m.id = medication_id and m.family_id = public.my_family_id()))
  and (cabinet_item_id is null or exists (select 1 from cabinet_items i where i.id = cabinet_item_id and i.family_id = public.my_family_id()))
);
create policy prn_undo on prn_doses for delete to authenticated using (
  family_id = public.my_family_id() and by_member_id = public.my_member_id() and created_at > now() - interval '10 minutes'
);

create policy push_own on push_subscriptions for all to authenticated
  using (member_id = public.my_member_id())
  with check (member_id = public.my_member_id() and family_id = public.my_family_id());

-- invites and sent_notifications: no policies, reachable only through functions / service role.

-- ------------------------------------------------------------------ grants
-- Supabase grants ALL on new tables to anon and authenticated by default. Start from nothing
-- and grant only what the app needs (row level security then limits which rows).
revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;

grant select on families, members, children, cabinet_items, medications, schedules,
  dose_events, prn_doses, push_subscriptions to authenticated;
grant update (display_name) on members to authenticated;
grant insert, update on children to authenticated;
grant insert, update, delete on cabinet_items to authenticated;
grant insert, update on medications to authenticated;
-- who and when are always filled in by the database, never by the phone
grant insert (medication_id, scheduled_for, status) on dose_events to authenticated;
grant insert (child_id, medication_id, cabinet_item_id, name, dose, given_at) on prn_doses to authenticated;
grant delete on dose_events, prn_doses to authenticated;
grant insert (endpoint, p256dh, auth), delete on push_subscriptions to authenticated;

revoke execute on function public.my_family_id(), public.my_member_id() from public, anon;
grant execute on function public.my_family_id(), public.my_member_id() to authenticated;
grant all on all tables in schema public to service_role;
