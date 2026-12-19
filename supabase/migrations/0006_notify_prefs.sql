-- Per-person notification preferences. Everything is on by default; a household member
-- added later is on for everyone, because we store the MUTED members, not the chosen ones.
alter table members
  add column muted_child_ids uuid[] not null default '{}',
  add column notify_due boolean not null default true,
  add column notify_given boolean not null default true,
  add column notify_expiry boolean not null default true;

-- Own row only: the existing members_update_self policy limits updates to user_id = auth.uid().
grant update (muted_child_ids, notify_due, notify_given, notify_expiry) on members to authenticated;
