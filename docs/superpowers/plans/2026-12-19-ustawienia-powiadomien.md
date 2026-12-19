# Ustawienia powiadomień – plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each signed-in person chooses which household members and which kinds of push notifications they receive.

**Architecture:** Four new columns on `members` (own row editable via the existing `members_update_self` policy plus a column grant). The pure `planNotifications` filters recipients by those preferences; dose reminders become one notification per recipient so the body can differ. Settings → Powiadomienia gets checkboxes that save immediately.

**Tech Stack:** Postgres migration, shared Deno/TS domain code, React 19 + Vitest.

**Spec:** docs/superpowers/specs/2026-12-19-ustawienia-powiadomien-design.md

## Global Constraints

- Defaults: everything on; a household member added later is on for everyone (store the MUTED list).
- Copy (exact): section label „Powiadamiaj mnie o lekach:”, „Rodzaje powiadomień:”, „Pora dawki (i powtórki co 15 min)”, „Podane przez inne osoby”, „Apteczka – koniec ważności”.
- „Podane przez inne osoby” covers both scheduled „given” and as-needed (PRN) messages.
- Today screen, calendar, icon badge and the test push are unchanged.
- No “nobody gets reminders about X” warning.
- Checkboxes use `label.check` (existing style); touch target ≥ 48 px.

## Review Focus

1. A member row from before the migration / missing prefs → treated as all-on (no one silently loses reminders). Test in Task 1.
2. Muted list holds an id of a deleted household member → harmless, ignored. Test in Task 1.
3. A grouped dose reminder with two household members where the recipient muted one → body lists only the other; title names only the other. Test in Task 1.
4. A user tries to change ANOTHER member's prefs → refused by RLS. Test in Task 1.
5. Saving a checkbox fails (offline) → the checkbox returns to its previous state and an error shows. Test in Task 2.

---

### Task 1: Preferences in the database and in reminder planning

**Files:**
- Create: `supabase/migrations/0006_notify_prefs.sql`
- Modify: `supabase/functions/_shared/domain/types.ts`, `supabase/functions/_shared/domain/mappers.ts`, `supabase/functions/_shared/domain/reminders.ts`
- Test: `tests/domain/reminders.test.ts`, `tests/domain/mappers.test.ts`, `tests/db/notify-prefs.test.ts`

**Interfaces:**
- Produces: `type NotifyPrefs = { mutedChildIds: string[]; due: boolean; given: boolean; expiry: boolean }`, `DEFAULT_PREFS: NotifyPrefs` (all on, empty list), `Member.prefs?: NotifyPrefs` (missing = DEFAULT_PREFS), `rowToMember` reads `muted_child_ids`, `notify_due`, `notify_given`, `notify_expiry` (missing columns → defaults).

- [ ] **Step 1: Failing tests**
  - reminders: `dose reminder skips a recipient who turned off "Pora dawki"`; `a muted household member is left out of the grouped body and title` (two children c1 Zosia, c2 Leon at 14:00; tata mutes c2 → tata's payload title `14:00 · Zosia`, body only Zosia lines; mama's lists both); `a recipient who muted every member in the group gets nothing`; `"given" and PRN messages respect "Podane przez inne osoby" and muted members`; `expiry respects "Apteczka – koniec ważności"`; `a member without prefs gets everything`; `an unknown id in the muted list changes nothing`.
  - Dose reminder keys become `dose:F:<scheduledFor>:<n>:<memberId>`, one notification per recipient; update existing expectations accordingly.
  - mappers: `rowToMember maps notification preferences, and defaults when columns are absent`.
  - db: `a member can change own notification prefs`; `a member cannot change someone else's prefs` (update affects 0 rows); `new member starts with all on`.
- [ ] **Step 2: Run** `npx vitest run tests/domain` and `npm run test:db` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement**
  - Migration: `alter table members add column muted_child_ids uuid[] not null default '{}', add column notify_due boolean not null default true, add column notify_given boolean not null default true, add column notify_expiry boolean not null default true; grant update (muted_child_ids, notify_due, notify_given, notify_expiry) on members to authenticated;`
  - `planNotifications`: helper `prefsOf(memberId)`; due → per recipient with `due` on, doses filtered to non-muted children, skip if none; given/PRN → `allExcept(by)` filtered by `given` and child not muted; expiry → filtered by `expiry`.
- [ ] **Step 4: Run** `npm test`, `npm run test:db`, `npm run typecheck`, deno check of `tick` — Expected: all pass.
- [ ] **Step 5: Commit** `feat(push): preferencje powiadomień w bazie i w planowaniu`

### Task 2: Settings checkboxes

**Files:**
- Modify: `src/data/api.ts`, `src/data/supabaseApi.ts`, `src/data/fakeApi.ts`, `src/screens/Settings.tsx`, `PRZEWODNIK.md`
- Test: `tests/ui/settings.test.tsx`

**Interfaces:**
- Consumes: `NotifyPrefs`, `DEFAULT_PREFS`, `Member.prefs` (Task 1).
- Produces: `FamilyApi.saveMyNotifyPrefs(p: NotifyPrefs): Promise<void>`.

- [ ] **Step 1: Failing tests** in settings: `notification preferences list every household member and three kinds, all on by default`; `unticking a household member saves it as muted and survives reload`; `unticking a kind saves it`; `a failed save restores the checkbox and shows the error` (fake throws once).
- [ ] **Step 2: Run** `npx vitest run tests/ui/settings.test.tsx` — Expected: new tests FAIL.
- [ ] **Step 3: Implement** a `NotifyPrefsEditor` in Settings under the Powiadomienia buttons, two `fieldset`s with legends from Global Constraints; each change calls `saveMyNotifyPrefs` with the full new prefs then `reload()`; on error revert and show the existing `FAIL` text. supabaseApi updates own row by `me.id`. Guide: one paragraph in section 4.
- [ ] **Step 4: Run** `npm test`, `npm run typecheck`, `npm run build` — Expected: all pass.
- [ ] **Step 5: Commit** `feat(ui): ustawienia powiadomień w Ustawieniach`

After both: apply migration 0006 to production with `scripts/apply-sql.mjs`, redeploy `tick`, push to main (publishes the app).
