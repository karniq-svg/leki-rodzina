# Dawka w ciągu dnia – plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A scheduled medicine can be due "any time of the day", with an optional reminder hour.
**Architecture:** `schedules.anytime` + `schedules.remind_at`; such a schedule yields one PlannedDose per covered day at local midnight, flagged `anytime`; status and reminders read the flag.
**Tech Stack:** Postgres migration, shared TS domain (Deno + Vite), React 19, Vitest.
**Spec:** docs/superpowers/specs/2026-12-20-dawka-w-ciagu-dnia-design.md

## Global Constraints
- Copy (exact): „Kiedy:”, „O stałych godzinach”, „O dowolnej porze dnia”, „Przypomnij, jeśli nie podano do (opcjonalnie)”, label on rows „w ciągu dnia”, notification body line suffix „ – jeszcze nie podano dziś”, plan summary „· w ciągu dnia” and „, przypomnienie HH:MM”.
- Default reminder: empty (no reminder).
- No repeats for anytime reminders; notification prefs apply.

## Review Focus
1. Anytime dose and a timed dose at the same reminder minute → one grouped notification per person, timed one still repeats, anytime one does not. Test in Task 1.
2. DST days: midnight instant must still be the local midnight (Europe/Warsaw). Test in Task 1.
3. Editing a timed medicine into anytime (and back) creates a new schedule version; old events stay. Test in Task 2.
4. Anytime dose never appears among yesterday's carried-over doses. Test in Task 1.
5. Validation: anytime needs no times; remind time optional. Test in Task 2.

---

### Task 1: Domain + database
**Files:** Create `supabase/migrations/0007_anytime.sql`; Modify domain `types.ts`, `mappers.ts`, `schedule.ts`, `status.ts`, `reminders.ts`; Tests `tests/domain/{schedule,status,reminders,mappers}.test.ts`, `tests/db/anytime.test.ts`.
**Produces:** `Schedule.anytime?: boolean`, `Schedule.remindAt?: HHMM | null`; `PlannedDose.anytime?: { remindAt: HHMM | null }` (localTime '00:00'); `ScheduleInput` gains the same two optional fields.
- [ ] Failing tests: planned anytime dose at local midnight (incl. a DST day); status upcoming all day without remindAt, late after remindAt, missed next day; not carried over; one reminder at remindAt (n=0 only, no repeats), body suffix; grouped with a timed dose at same minute; prefs respected; mapper reads `anytime`/`remind_at`; DB accepts empty times with anytime and rejects bad remind_at.
- [ ] Migration: `alter table schedules add column anytime boolean not null default false, add column remind_at text check (remind_at ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');`
- [ ] Implement; `npm test`, `npm run test:db`, typecheck, deno check tick → all pass. Commit.

### Task 2: Form, lists, API, guide
**Files:** `src/screens/MedicationForm.tsx`, `src/screens/Medications.tsx` (planSummary), `src/screens/Today.tsx`, `src/screens/Calendar.tsx`, `src/data/supabaseApi.ts`, `src/data/fakeApi.ts`, `PRZEWODNIK.md`; tests `tests/ui/{medications,today,calendar}.test.tsx`.
- [ ] Failing tests: form saves anytime with/without remind hour and no times; switching back to fixed requires a time; summary texts; Today/Calendar show „w ciągu dnia” with Podane; edit timed→anytime saves a new schedule.
- [ ] Implement; full suite, typecheck, build, screenshot. Commit.

After both: apply 0007 to production, redeploy tick, push main.
