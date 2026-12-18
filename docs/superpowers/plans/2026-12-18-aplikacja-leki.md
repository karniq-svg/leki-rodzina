# Leki dziecka – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

## Podsumowanie dla zamawiającego (po polsku)

Budowa w 17 krokach. Każdy krok kończy się testami i zapisem w historii projektu.
1–6: „mózg” aplikacji, czyli wyliczanie dawek, statusów, ostrzeżeń i przypomnień (bez wyglądu, w pełni przetestowany).
7–8: baza danych w chmurze z zabezpieczeniami (każda rodzina widzi tylko swoje dane) i blokadą podwójnej dawki.
9: automat, który co minutę sprawdza, komu wysłać przypomnienie.
10–16: ekrany: logowanie i rodzina, „Dziś”, „Podaj teraz”, leki, kalendarz, apteczka, ustawienia i powiadomienia.
17: uruchomienie w internecie i **przewodnik dla Ciebie**. Tu będziesz potrzebny: założysz konto Supabase i repozytorium GitHub (poprowadzę), a na koniec sprawdzimy wszystko na Waszych dwóch telefonach.

---

**Goal:** A Polish-language, white/light-blue PWA where two (or more) parents on iPhone and Android track a child's scheduled and as-needed medications plus a home medicine cabinet, fully synced, with push reminders.

**Architecture:** Pure, framework-free domain logic (schedule expansion, statuses, PRN checks, reminder planning) lives in `supabase/functions/_shared/domain/` so both the React app (Vite) and the Supabase Edge Function (Deno) import the same code. Supabase Postgres holds data behind RLS; realtime pushes changes to both phones; `pg_cron` calls a `tick` Edge Function every minute that plans and sends Web Push notifications, deduplicated through a `sent_notifications` table. The app is a static build on GitHub Pages.

**Tech Stack:** Vite + React 19 + TypeScript, vite-plugin-pwa (injectManifest), date-fns 4 + @date-fns/tz, @supabase/supabase-js 2, Vitest + @testing-library/react + jsdom, `pg` for DB tests against local Postgres 16, Deno Edge Functions with `npm:web-push@3`, GitHub Actions → GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-18-aplikacja-leki-design.md`

## Global Constraints

- All UI copy in Polish. Time zone for every local date/time: `Europe/Warsaw` (DST must be correct).
- Colours: background `#FFFFFF`, card background `#E8F4FD`, buttons `#2B8FD6`, headings `#0B5A94`, given `#2E9E5B`, missed/skipped/expired `#D64545`, late `#E8890C`. Child palette: `#2B8FD6, #7CC4F2, #5B6CD6, #2EB8A6, #E8890C, #D65B9A`.
- Large tap targets: every button min-height 48 px; system font stack.
- Cost 0 zł: only Supabase Free and GitHub Pages; no paid service, no card.
- No medical advice: the app never suggests doses, intervals or limits.
- Repeat reminders every 15 minutes, max 3 times (n = 1..3). Undo window 10 minutes. Expiry reminder at 09:00 on the expiry day. Invite code: 6 digits, valid 24 h, single use.
- Marking any dose requires a live connection (`navigator.onLine` and realtime channel `SUBSCRIBED`).
- Login: email + one-time code typed in the app (no magic link), because an iOS home-screen app does not share storage with Safari.
- Domain files import each other with explicit `.ts` extensions (Deno requirement); tsconfig sets `allowImportingTsExtensions`.
- Gender-neutral copy: never conjugate verbs by parent name and never decline the child's name (use “Podane przez: Mama”, “Zosia · …”).
- Commit after every task; commit messages end with the session attribution lines.

## Review Focus

1. Two parents press “Podane” on the same dose at the same moment (or one on a stale screen) → exactly one event is stored; the second phone shows “Ta dawka została już podana przez {imię} o {HH:mm}”. Pinned in Task 7 (unique constraint test) and Task 11 (conflict UI test).
2. DST days (2027-03-28 spring forward, 2027-10-31 fall back) and doses at 00:00/23:30 → local times stay as entered, reminders fire at the right instant. Pinned in Task 2.
3. Dosage edited mid-day after the 08:00 dose was given → today's 08:00 stays “given”, no duplicate 08:00 appears, later doses follow the new plan. Pinned in Task 8 (`replace_schedule`) and Task 2 (validFrom/validTo).
4. Phone offline or realtime dropped → buttons “Podane/Pomiń/Podaj teraz” disabled with the banner “Brak połączenia – nie można teraz oznaczać dawek”. Pinned in Task 11.
5. iPhone user logs in in Safari, then adds to home screen (separate storage, lost session) → on iOS in a browser tab the app shows the install guide *before* login. Also the `tick` function was down for 30 minutes → no burst of stale reminders when it resumes (5-minute send window). Pinned in Task 10 and Task 6.

---

## File Structure

```
leki-rodzina/
  package.json, vite.config.ts, tsconfig.json, index.html, .gitignore, .env.example
  scripts/
    test-db.sh                  # start local Postgres 16, create leki_test
    apply-sql.mjs               # run SQL files through Supabase Management API
    configure-auth.mjs          # set OTP email template + site URL via Management API
  supabase/
    migrations/0001_schema.sql  # tables, RLS, helper fns
    migrations/0002_rpc.sql     # create_family, create_invite, join_family, remove_member, replace_schedule, end_medication
    migrations/0003_realtime.sql# add tables to supabase_realtime publication (guarded)
    setup/cron.sql              # pg_cron + pg_net + vault: call tick every minute (run once, not in tests)
    functions/_shared/domain/   # pure TS shared by app + Deno
      types.ts time.ts schedule.ts status.ts prn.ts expiry.ts reminders.ts
    functions/_shared/push.ts   # web-push sender (Deno)
    functions/_shared/tick-core.ts   # runTick(deps, now) – pure orchestration, tested in Vitest
    functions/tick/index.ts, functions/tick/deno.json
    functions/test-push/index.ts, functions/test-push/deno.json
  src/
    main.tsx App.tsx sw.ts theme.css
    lib/route.ts lib/format.ts lib/platform.ts lib/push.ts
    data/api.ts data/supabaseApi.ts data/mappers.ts data/fakeApi.ts data/useFamilyData.ts data/useOnline.ts
    screens/ InstallGuide.tsx Login.tsx Onboarding.tsx Today.tsx GiveNowSheet.tsx Calendar.tsx
             Medications.tsx MedicationForm.tsx Cabinet.tsx CabinetItemForm.tsx Settings.tsx
    components/ TabBar.tsx DoseRow.tsx ChildrenEditor.tsx Banner.tsx TagInput.tsx
  tests/
    domain/*.test.ts  db/*.test.ts  db/helpers.ts db/supabase-stub.sql  ui/*.test.tsx  tick/*.test.ts
  .github/workflows/deploy.yml
  PRZEWODNIK.md                 # step-by-step guide for the owner (Polish)
```

## Shared Types (defined in Task 2, used everywhere)

`supabase/functions/_shared/domain/types.ts`:

```ts
export type ISODate = string;            // 'YYYY-MM-DD', a Europe/Warsaw local date
export type HHMM = string;               // '08:00'
export type Member = { id: string; userId: string; displayName: string };
export type Child = { id: string; name: string; color: string };
export type Medication = {
  id: string; childId: string; name: string; kind: 'lek' | 'suplement'; dose: string;
  note: string | null; cabinetItemId: string | null; isPrn: boolean;
  minIntervalMinutes: number | null; maxPerDay: number | null; endedAt: string | null;
};
export type Schedule = {
  id: string; medicationId: string; times: HHMM[]; weekdays: number[] | null; // ISO 1=Mon..7=Sun, null = every day
  startDate: ISODate; endDate: ISODate | null; validFrom: string; validTo: string | null; // ISO instants
};
export type DoseEvent = {
  id: string; medicationId: string; scheduledFor: string; status: 'given' | 'skipped';
  byMemberId: string | null; at: string;        // null after the member was removed
};
export type PlannedDose = { medicationId: string; childId: string; scheduledFor: string; localTime: HHMM };
export type DoseStatus = 'given' | 'skipped' | 'upcoming' | 'late' | 'missed';
export type DayStatus = 'none' | 'planned' | 'ok' | 'missed';
export type PrnDose = {
  id: string; childId: string; medicationId: string | null; cabinetItemId: string | null;
  name: string; dose: string; givenAt: string; createdAt: string; byMemberId: string | null;
};
export type CabinetItem = { id: string; name: string; expiresOn: ISODate; tags: string[]; note: string | null };
```

---

### Task 1: Project skeleton, theme, test runners

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `.gitignore`, `.env.example`, `src/main.tsx`, `src/App.tsx`, `src/theme.css`, `vitest.config.ts`, `tests/setup.ts`
- Test: `tests/ui/app.test.tsx`

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `test` (vitest run, excludes `tests/db`), `test:db` (vitest run `tests/db`), `typecheck` (tsc --noEmit). Path alias `@domain` → `supabase/functions/_shared/domain`. CSS variables `--bg --card --primary --heading --ok --bad --late`.

- [ ] **Step 1:** `npm create vite@latest . -- --template react-ts` (keep existing `docs/`), then `npm i @supabase/supabase-js date-fns @date-fns/tz` and `npm i -D vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom pg @types/pg vite-plugin-pwa`.
- [ ] **Step 2:** tsconfig: `"allowImportingTsExtensions": true, "noEmit": true, "strict": true`, include `src`, `tests`, `supabase/functions/_shared`; paths `@domain/*`. Vitest: jsdom env, setup file imports `@testing-library/jest-dom/vitest`, timezone forced with `process.env.TZ = 'UTC'` in setup (domain must not depend on host TZ).
- [ ] **Step 3: Write failing test** `tests/ui/app.test.tsx`: render `<App />` → `expect(screen.getByText('Leki dziecka')).toBeInTheDocument()`.
- [ ] **Step 4:** Run `npm test` → FAIL (text missing).
- [ ] **Step 5:** `App` renders a header “Leki dziecka”; `theme.css` defines the CSS variables from Global Constraints, `button { min-height: 48px }`, system font stack; `index.html` `lang="pl"`, `<meta name="theme-color" content="#2B8FD6">`, viewport with `viewport-fit=cover`.
- [ ] **Step 6:** `npm test` → PASS; `npm run typecheck` → no errors; `npm run build` → succeeds.
- [ ] **Step 7:** `.gitignore` adds `node_modules dist .env .tmp`. Commit “chore: szkielet aplikacji”.

### Task 2: Domain – time and schedule expansion

**Files:**
- Create: `supabase/functions/_shared/domain/types.ts` (as above), `time.ts`, `schedule.ts`
- Test: `tests/domain/time.test.ts`, `tests/domain/schedule.test.ts`

**Interfaces:**
- Produces (`time.ts`): `TZ = 'Europe/Warsaw'`; `localDate(instant: Date): ISODate`; `localTime(instant: Date): HHMM`; `zonedInstant(date: ISODate, time: HHMM): Date`; `isoWeekday(date: ISODate): number`; `addDays(date: ISODate, n: number): ISODate`; `startOfLocalDay(date: ISODate): Date`.
- Produces (`schedule.ts`): `plannedDosesForDate(date: ISODate, meds: Medication[], schedules: Schedule[]): PlannedDose[]` — sorted by `scheduledFor`, then `medicationId`.

- [ ] **Step 1: Write failing tests** (`time.test.ts`):
  - `zonedInstant('2026-12-18','08:00').toISOString() === '2026-12-18T07:00:00.000Z'`
  - `zonedInstant('2027-07-01','08:00').toISOString() === '2027-07-01T06:00:00.000Z'`
  - spring forward: `zonedInstant('2027-03-28','08:00')` → `'2027-03-28T06:00:00.000Z'`; `zonedInstant('2027-03-28','02:30')` → `'2027-03-28T01:30:00.000Z'` (non-existent time moves forward to 03:30 local)
  - fall back: `zonedInstant('2027-10-31','02:30')` → `'2027-10-31T00:30:00.000Z'` (first occurrence)
  - `localDate(new Date('2026-12-18T23:30:00Z')) === '2026-12-19'`; `localTime(new Date('2026-12-18T23:30:00Z')) === '00:30'`
  - `isoWeekday('2026-12-18') === 5`, `isoWeekday('2026-12-20') === 7`; `addDays('2027-03-27', 1) === '2027-03-28'`
- [ ] **Step 2: Write failing tests** (`schedule.test.ts`), with helper builders `med({...})`, `sched({...})`:
  - daily 08:00 and 20:00 → two doses on 2026-12-18 with `localTime` `'08:00'`,`'20:00'`, sorted.
  - `weekdays: [1,3]` → no doses on Friday 2026-12-18, one on Monday 2026-12-21.
  - `startDate '2026-12-19'` → none on 18th; `endDate '2026-12-24'` → one on 24th, none on 25th.
  - `isPrn: true` medication → no planned doses even with a schedule row.
  - Mid-day replacement: schedule A daily 08:00,20:00 with `validTo '2026-12-18T12:00:00Z'`; schedule B daily 08:00,21:00 with `validFrom '2026-12-18T12:00:00Z'` → on 2026-12-18 exactly `['08:00','21:00']` (08:00 from A, 21:00 from B; no duplicate 08:00); on 2026-12-19 `['08:00','21:00']` from B.
  - New medication: `validFrom = startOfLocalDay('2026-12-18')` → 08:00 dose on 18th is included.
  - Dose at `'00:00'` on 2026-12-18 → `scheduledFor '2026-12-17T23:00:00.000Z'` but belongs to local date 2026-12-18.
- [ ] **Step 3:** Run `npx vitest run tests/domain` → FAIL (modules missing).
- [ ] **Step 4:** Implement with `TZDate` from `@date-fns/tz` and date-fns `format/addDays`. A dose is included iff date within `[startDate, endDate]`, weekday matches (or `weekdays === null`), medication `!isPrn`, and `validFrom <= scheduledFor < (validTo ?? +∞)`.
- [ ] **Step 5:** Run → PASS. Commit “feat(domain): czas i wyliczanie dawek”.

### Task 3: Domain – dose and day status, undo window

**Files:**
- Create: `supabase/functions/_shared/domain/status.ts`
- Test: `tests/domain/status.test.ts`

**Interfaces:**
- Consumes: Task 2 types/time.
- Produces: `findEvent(dose: PlannedDose, events: DoseEvent[]): DoseEvent | undefined` (match on `medicationId` + equal instant); `doseStatus(dose: PlannedDose, event: DoseEvent | undefined, now: Date): DoseStatus`; `dayStatus(date: ISODate, planned: PlannedDose[], events: DoseEvent[], now: Date): DayStatus`; `lateCount(planned: PlannedDose[], events: DoseEvent[], now: Date): number`; `canUndo(atIso: string, now: Date): boolean`; `UNDO_MINUTES = 10`.

- [ ] **Step 1: Write failing tests:**
  - event present → its status (`'given'`/`'skipped'`), regardless of time.
  - no event, `now < scheduledFor` → `'upcoming'`; same local day and `now >= scheduledFor` → `'late'`; local date of dose < local date of now → `'missed'`.
  - `dayStatus`: no doses → `'none'`; future date → `'planned'`; past day all given → `'ok'`; past day one skipped → `'missed'`; past day one unmarked → `'missed'`; today with one late and others given → `'planned'`; today all given → `'ok'`; today one skipped → `'missed'`.
  - `lateCount` counts only `'late'` doses.
  - `canUndo(at, at+9m59s) === true`, `canUndo(at, at+10m) === false`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. **Step 5:** Commit “feat(domain): statusy dawek”.

### Task 4: Domain – as-needed (PRN) checks

**Files:**
- Create: `supabase/functions/_shared/domain/prn.ts`
- Test: `tests/domain/prn.test.ts`

**Interfaces:**
- Produces: `prnCheck(limits: { minIntervalMinutes: number | null; maxPerDay: number | null }, history: PrnDose[], at: Date): { lastDose: PrnDose | null; tooSoon: boolean; nextPossibleAt: Date | null; countLast24h: number; overDailyLimit: boolean }` — `history` already filtered to one child + one medicine; counts doses with `givenAt` in `(at-24h, at]`; `overDailyLimit` means giving one more would exceed `maxPerDay`. `sameMedicine(a: PrnDose, medicationId: string | null, cabinetItemId: string | null): boolean` (match on medicationId if set, else cabinetItemId). `formatRemaining(ms: number): string` → `'3 h 50 min'`, `'45 min'`, `'1 h'`.

- [ ] **Step 1: Write failing tests:**
  - no history → `{lastDose:null, tooSoon:false, nextPossibleAt:null, countLast24h:0, overDailyLimit:false}`.
  - interval 360 min, last at 02:10Z, `at` 04:10Z → `tooSoon:true`, `nextPossibleAt` 08:10Z; `at` 08:10Z → `tooSoon:false`.
  - interval null → `tooSoon:false`, `nextPossibleAt:null`.
  - maxPerDay 4 with 4 doses in last 24 h → `overDailyLimit:true`; with one of them 24h01m ago → `false`, `countLast24h:3`.
  - `lastDose` is the latest `givenAt`, even if history is unsorted.
  - `formatRemaining(230*60000)==='3 h 50 min'`, `(45*60000)==='45 min'`, `(60*60000)==='1 h'`.
- [ ] **Steps 2–5:** FAIL → implement → PASS → commit “feat(domain): dawki doraźne”.

### Task 5: Domain – cabinet expiry

**Files:**
- Create: `supabase/functions/_shared/domain/expiry.ts`
- Test: `tests/domain/expiry.test.ts`

**Interfaces:**
- Produces: `isExpired(item: CabinetItem, today: ISODate): boolean` (true when `expiresOn <= today`); `expiresToday(item: CabinetItem, today: ISODate): boolean`; `TAG_SUGGESTIONS = ['gorączka','ból','alergia','kaszel','katar','brzuch','skóra','rany','witaminy','oczy','uszy']`; `filterCabinet(items: CabinetItem[], q: { text: string; tag: string | null }): CabinetItem[]` (case/diacritic-insensitive name match, tag exact) sorted by `expiresOn` ascending.

- [ ] **Step 1: Write failing tests:** expiry on the day → `isExpired` true and `expiresToday` true; day before → both false; day after → `isExpired` true, `expiresToday` false; `filterCabinet` with text `'nurofen'` matches `'Nurofen Forte'`, text `'zel'` matches `'Żel na rany'`; tag filter; sort order.
- [ ] **Steps 2–5:** FAIL → implement → PASS → commit “feat(domain): apteczka”.

### Task 6: Domain – notification planner

**Files:**
- Create: `supabase/functions/_shared/domain/reminders.ts`
- Test: `tests/domain/reminders.test.ts`

**Interfaces:**
- Consumes: Tasks 2–5.
- Produces:
```ts
export type FamilyTickData = {
  familyId: string; members: Member[]; children: Child[]; medications: Medication[]; schedules: Schedule[];
  events: DoseEvent[];          // events for today's doses plus events with `at` in last 10 min
  prnDoses: PrnDose[];          // createdAt in last 10 min
  cabinetItems: CabinetItem[];  // expiresOn === today
};
export type OutgoingNotification = {
  key: string; familyId: string; recipientMemberIds: string[];
  payload: { title: string; body: string; url: string; tag: string; badge: number };
};
export function planNotifications(f: FamilyTickData, now: Date): OutgoingNotification[];
export const REPEAT_MINUTES = 15, MAX_REPEATS = 3, SEND_WINDOW_MINUTES = 5, EXPIRY_HOUR = '09:00';
```
Rules (exact copy):
  - **Dose reminder** for repeat `n ∈ 0..3`: candidate when the dose is unmarked and `now ∈ [scheduledFor + 15n min, scheduledFor + 15n min + 5 min)`. Group unmarked doses with the same `scheduledFor` and `n`. Key `dose:{familyId}:{scheduledFor}:{n}`. Title `"{HH:mm} · {child names joined ', '}"`, prefixed with `"Przypomnienie ({n}/3): "` when n>0. Body: one line per dose `"{child}: {med} {dose}"` joined `\n`. tag `dose-{scheduledFor}`. Recipients: all members.
  - **Given (scheduled)**: for each event with `status==='given'` and `at` within the last 10 min. Key `given:{eventId}`. Title `"✓ {child} · {med} {dose}"`, body `"Podane przez: {member}, {HH:mm of at}"`, tag `given-{eventId}`. Recipients: all members except `byMemberId`.
  - **PRN given**: each PRN dose with `createdAt` within last 10 min. Key `prn:{id}`. Title `"💊 {child} · {name} {dose}"`, body `"Podane doraźnie przez: {member}, {HH:mm of givenAt}"`. Recipients: all except giver.
  - **Expiry**: when local time ≥ 09:00, each item with `expiresToday`. Key `expiry:{itemId}:{expiresOn}`, title `"⚠ Apteczka"`, body `"{name} traci dziś ważność"`, tag `expiry-{itemId}`. Recipients: all.
  - All payloads: `url: '#/dzis'` (expiry: `'#/apteczka'`), `badge = lateCount(today's planned doses, events, now)`.
  - Medications with `endedAt` set before the dose are excluded by Task 2 via schedule `validTo` – planner adds nothing.

- [ ] **Step 1: Write failing tests** (fixture: family with members Mama/Tata, child Zosia, Antybiotyk 5 ml daily 14:00 and Witamina D 1 kropla daily 14:00; date 2026-12-18 so 14:00 = 13:00Z):
  - at 13:00:30Z → one notification, title `'14:00 · Zosia'`, body `'Zosia: Antybiotyk 5 ml\nZosia: Witamina D 1 kropla'`, key `'dose:F:2026-12-18T13:00:00.000Z:0'`, recipients both, badge 2.
  - Antybiotyk given at 13:05Z by Mama; at 13:15:10Z → repeat 1 only for Witamina D, title `'Przypomnienie (1/3): 14:00 · Zosia'`, plus a given notification to Tata only: title `'✓ Zosia · Antybiotyk 5 ml'`, body `'Podane przez: Mama, 14:05'`.
  - at 13:20Z (outside 5-min window of n=1, before n=2) → no dose reminders.
  - at 14:00:00Z (would be n=4) → none.
  - **Stale resume:** at 13:40Z with nothing sent before → none (13:40 is outside the n=2 window [13:30, 13:35)), so no burst of old reminders.
  - PRN created 2 min ago by Tata → one to Mama with title `'💊 Zosia · Nurofen 5 ml'`.
  - Expiry item expiring today: at 07:59Z (08:59 local) → none; at 08:00Z → one to both, body `'Nurofen (syrop) traci dziś ważność'`.
- [ ] **Steps 2–5:** FAIL → implement → PASS → commit “feat(domain): planowanie powiadomień”.

### Task 7: Database schema, RLS, local test harness

**Files:**
- Create: `scripts/test-db.sh`, `tests/db/supabase-stub.sql`, `tests/db/helpers.ts`, `supabase/migrations/0001_schema.sql`
- Test: `tests/db/rls.test.ts`

**Interfaces:**
- Produces tables (all with `id uuid primary key default gen_random_uuid()`, `created_at timestamptz default now()`, `family_id uuid not null default public.my_family_id() references families on delete cascade` except `families`):
  - `families()`; `members(user_id uuid unique not null references auth.users, display_name text not null check (length(display_name) between 1 and 30))`
  - `invites(code text unique not null, expires_at timestamptz not null, created_by uuid references members)`
  - `children(name text not null, color text not null)`
  - `cabinet_items(name text not null, expires_on date not null, tags text[] not null default '{}', note text)`
  - `medications(child_id uuid not null references children on delete cascade, name text not null, kind text not null check (kind in ('lek','suplement')), dose text not null, note text, cabinet_item_id uuid references cabinet_items on delete set null, is_prn boolean not null default false, min_interval_minutes int check (> 0), max_per_day int check (> 0), ended_at timestamptz)`
  - `schedules(medication_id uuid not null references medications on delete cascade, times text[] not null, weekdays smallint[], start_date date not null, end_date date, valid_from timestamptz not null, valid_to timestamptz)`
  - `dose_events(medication_id uuid not null references medications on delete cascade, scheduled_for timestamptz not null, status text not null check (status in ('given','skipped')), by_member_id uuid default public.my_member_id() references members on delete set null` (nullable so history survives removing a member), `at timestamptz not null default now(), unique (medication_id, scheduled_for))`
  - `prn_doses(child_id uuid not null references children on delete cascade, medication_id uuid references medications on delete set null, cabinet_item_id uuid references cabinet_items on delete set null, name text not null, dose text not null, given_at timestamptz not null, by_member_id uuid default public.my_member_id() references members on delete set null)`
  - `push_subscriptions(member_id uuid not null references members on delete cascade, endpoint text unique not null, p256dh text not null, auth text not null)`
  - `sent_notifications(key text primary key, sent_at timestamptz not null default now())` – no RLS access for `authenticated` (service role only).
  - Functions (security definer, `search_path = public`): `my_family_id() returns uuid`, `my_member_id() returns uuid`.
- RLS on every table: `family_id = my_family_id()` for select/insert/update/delete; `dose_events`/`prn_doses` insert also requires `by_member_id = my_member_id()` and referenced medication/child/cabinet item in the same family; delete only when `at > now() - interval '10 minutes'` (`prn_doses`: `created_at`); no update on `dose_events`/`prn_doses`. `members`: select within family only, no direct insert/update/delete (RPC only) except update own `display_name`. `invites`: no direct access. `push_subscriptions`: all ops only where `member_id = my_member_id()`.
- `tests/db/helpers.ts`: `db(): pg.Client` (connects `postgres://postgres:postgres@127.0.0.1:5432/leki_test`); `resetDb()` (drop+recreate schema public, auth; run stub + all `supabase/migrations/*.sql` in order); `createUser(email): Promise<string>` (insert into `auth.users`); `asUser<T>(userId, fn: (c) => Promise<T>)` (BEGIN; `set local role authenticated`; `select set_config('request.jwt.claim.sub', $1, true)`; fn; COMMIT, ROLLBACK on error).

- [ ] **Step 1:** `scripts/test-db.sh`: `pg_ctlcluster 16 main start` (idempotent), set postgres password `postgres` via `su postgres -c psql`, `createdb leki_test` if missing. Stub SQL: roles `anon`, `authenticated`, `service_role` (bypassrls), schema `auth`, `auth.users(id uuid pk, email text)`, `auth.uid()` reading `request.jwt.claim.sub`; grants usage on `auth` and `public` to `authenticated`. Migration ends with `grant select, insert, update, delete on all tables in schema public to authenticated` and `revoke all on sent_notifications from authenticated, anon`.
- [ ] **Step 2: Write failing tests** (`rls.test.ts`, families A and B created directly as superuser with a member each):
  - user A selects `children` → sees only family A's rows.
  - user A inserts a child without `family_id` → row gets family A.
  - user A inserts a `dose_events` row for family B's medication → error.
  - two inserts of the same `(medication_id, scheduled_for)` → second fails with code `23505`. (**Review Focus 1**)
  - user A deletes own dose event 5 min old → ok; with `at = now() - 11 min` → 0 rows deleted.
  - user A selects `sent_notifications` → permission denied.
  - user A inserts a `push_subscriptions` row for B's member → error.
- [ ] **Step 3:** `bash scripts/test-db.sh && npm run test:db` → FAIL. **Step 4:** Write `0001_schema.sql`. **Step 5:** Run → PASS. **Step 6:** Commit “feat(db): schemat i zabezpieczenia”.

### Task 8: Database RPCs (family, invites, schedules)

**Files:**
- Create: `supabase/migrations/0002_rpc.sql`, `supabase/migrations/0003_realtime.sql`
- Test: `tests/db/rpc.test.ts`

**Interfaces:**
- Produces (all `security definer`, `search_path = public`, granted to `authenticated`; errors raised with `raise exception '<code>'` so the client can map them):
  - `create_family(p_display_name text) returns uuid` – error `already_member`.
  - `create_invite() returns table(code text, expires_at timestamptz)` – 6-digit zero-padded random, unique among unexpired, `expires_at = now() + 24h`; caller must be a member (`not_member`).
  - `join_family(p_code text, p_display_name text) returns uuid` – errors `invalid_code` (missing or expired), `already_member`; deletes the invite (single use).
  - `remove_member(p_member_id uuid) returns void` – same family only (`not_allowed`).
  - `replace_schedule(p_medication_id uuid, p_times text[], p_weekdays smallint[], p_start_date date, p_end_date date) returns uuid` – medication in caller's family; closes the open schedule (`valid_to = now()`); new row `valid_from = (p_start_date::timestamp at time zone 'Europe/Warsaw')` when the medication had no schedule before, else `now()`. Validates `times` matching `^([01]\d|2[0-3]):[0-5]\d$`, non-empty (`invalid_times`).
  - `end_medication(p_medication_id uuid) returns void` – sets `ended_at = now()`, closes the open schedule.
- `0003_realtime.sql`: if publication `supabase_realtime` exists, add `members, children, medications, schedules, dose_events, prn_doses, cabinet_items`.

- [ ] **Step 1: Write failing tests:**
  - create_family twice → second raises `already_member`; join with code → member in same family; reuse of the same code → `invalid_code`; expired code (update `expires_at` as superuser) → `invalid_code`.
  - replace_schedule on new medication → `valid_from` = local midnight of start date (`'2026-12-18'` → `2026-12-17T23:00Z`).
  - **Review Focus 3:** given event at 08:00 today, then replace_schedule with times `{08:00,21:00}` → exactly one open schedule; old one has `valid_to` ≈ now; dose event untouched.
  - `invalid_times` on `{'8:00'}` and on `{}`.
  - end_medication → `ended_at` set and no open schedule.
  - user B cannot call remove_member on A's member → `not_allowed`.
- [ ] **Steps 2–5:** FAIL → implement → PASS → commit “feat(db): funkcje rodziny i harmonogramów”.

### Task 9: Reminder runner and Edge Functions

**Files:**
- Create: `supabase/functions/_shared/tick-core.ts`, `supabase/functions/_shared/push.ts`, `supabase/functions/tick/index.ts`, `supabase/functions/tick/deno.json`, `supabase/functions/test-push/index.ts`, `supabase/functions/test-push/deno.json`, `supabase/setup/cron.sql`
- Test: `tests/tick/tick-core.test.ts`

**Interfaces:**
- Consumes: `planNotifications`, `FamilyTickData` (Task 6).
- Produces:
```ts
export type PushSub = { id: string; memberId: string; endpoint: string; p256dh: string; auth: string };
export type TickDeps = {
  loadFamilies(now: Date): Promise<{ data: FamilyTickData; subscriptions: PushSub[] }[]>;
  claimKey(key: string): Promise<boolean>;           // insert into sent_notifications on conflict do nothing; true if inserted
  sendPush(sub: PushSub, payload: OutgoingNotification['payload']): Promise<'ok' | 'gone' | 'error'>;
  deleteSubscription(id: string): Promise<void>;
  pruneSent(olderThan: Date): Promise<void>;
};
export async function runTick(deps: TickDeps, now: Date): Promise<{ sent: number; skipped: number; removed: number }>;
```
  - `push.ts`: `sendWebPush(sub, payload, vapid: { publicKey; privateKey; subject })` using `npm:web-push`; maps HTTP 404/410 → `'gone'`.
  - `tick/index.ts`: rejects unless header `x-tick-secret` equals env `TICK_SECRET` (401); builds deps with service-role supabase-js (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`), VAPID from env `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Deployed with `--no-verify-jwt`.
  - `test-push/index.ts`: verifies the caller's JWT via `supabase.auth.getUser(token)`, finds the caller's member, sends `{ title: 'Próbne powiadomienie', body: 'Powiadomienia działają na tym telefonie ✓', url: '#/ustawienia', tag: 'test', badge: 0 }` to that member's subscriptions; returns `{ sent: number }`.
  - `deno.json` import map: `date-fns`, `@date-fns/tz`, `@supabase/supabase-js`, `web-push` → `npm:` specifiers.
  - `cron.sql` (owner runs once, not in tests): enable `pg_cron`, `pg_net`; store project URL and tick secret in Vault; `cron.schedule('leki-tick', '* * * * *', $$ select net.http_post(url := <vault url>/functions/v1/tick, headers := jsonb_build_object('x-tick-secret', <vault secret>, 'Content-Type','application/json')) $$)`.

- [ ] **Step 1: Write failing tests** with in-memory fake deps:
  - one candidate, two subscriptions for recipients → `sendPush` called twice, `sent: 2`.
  - `claimKey` false → nothing sent, `skipped: 1`.
  - `sendPush` returns `'gone'` → `deleteSubscription` called, `removed: 1`.
  - recipient filter: given-notification is not sent to the giver's subscriptions.
  - `pruneSent` called with `now - 7 days`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement `runTick`. **Step 4:** PASS.
- [ ] **Step 5:** `npx -y deno check supabase/functions/tick/index.ts supabase/functions/test-push/index.ts` → no errors.
- [ ] **Step 6:** Commit “feat(push): automat przypomnień”.

### Task 10: Data layer, install guide, login and onboarding

**Files:**
- Create: `src/data/api.ts`, `src/data/mappers.ts`, `src/data/supabaseApi.ts`, `src/data/fakeApi.ts`, `src/data/useFamilyData.ts`, `src/data/useOnline.ts`, `src/lib/route.ts`, `src/lib/platform.ts`, `src/lib/format.ts`, `src/screens/InstallGuide.tsx`, `src/screens/Login.tsx`, `src/screens/Onboarding.tsx`, `src/components/ChildrenEditor.tsx`, `src/components/TabBar.tsx`, `src/components/Banner.tsx`; modify `src/App.tsx`
- Test: `tests/ui/mappers.test.ts`, `tests/ui/onboarding.test.tsx`, `tests/ui/install.test.tsx`

**Interfaces:**
- Produces (`api.ts`):
```ts
export type FamilySnapshot = { me: Member; members: Member[]; children: Child[]; medications: Medication[];
  schedules: Schedule[]; events: DoseEvent[]; prnDoses: PrnDose[]; cabinetItems: CabinetItem[] };  // events/prn: last 366 days
export type MarkResult = { ok: true } | { ok: false; conflict: DoseEvent };
export type MedicationInput = Omit<Medication, 'id' | 'endedAt'> & { id?: string;
  schedule: { times: HHMM[]; weekdays: number[] | null; startDate: ISODate; endDate: ISODate | null } | null };
export interface AuthApi {
  session(): Promise<{ userId: string } | null>;
  sendCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<void>;   // throws Error('bad_code')
  signOut(): Promise<void>;
  myMember(): Promise<Member | null>;
  createFamily(displayName: string): Promise<void>;
  joinFamily(code: string, displayName: string): Promise<void>; // throws Error('invalid_code')
}
export interface FamilyApi {
  loadAll(): Promise<FamilySnapshot>;
  subscribe(onChange: () => void, onStatus: (live: boolean) => void): () => void;
  markDose(medicationId: string, scheduledFor: string, status: 'given' | 'skipped'): Promise<MarkResult>;
  undoDose(eventId: string): Promise<void>;
  givePrn(input: Omit<PrnDose, 'id' | 'createdAt' | 'byMemberId'>): Promise<void>;
  undoPrn(id: string): Promise<void>;
  saveMedication(input: MedicationInput): Promise<string>;   // insert/update row, then replace_schedule when schedule given
  endMedication(id: string): Promise<void>;
  saveChild(c: Omit<Child, 'id'> & { id?: string }): Promise<void>;
  saveCabinetItem(i: Omit<CabinetItem, 'id'> & { id?: string }): Promise<void>;
  deleteCabinetItem(id: string): Promise<void>;
  createInvite(): Promise<{ code: string; expiresAt: string }>;
  removeMember(id: string): Promise<void>;
  renameMe(displayName: string): Promise<void>;
  savePushSubscription(sub: PushSubscriptionJSON): Promise<void>;
  sendTestPush(): Promise<number>;
}
```
  - `fakeApi.ts`: `createFakeBackend(): { as(member: Member): FamilyApi & AuthApi; store }` – shared in-memory store; every write notifies all subscribers; `markDose` enforces the unique rule and returns `{ok:false, conflict}`; `setLive(false)` toggles `onStatus`.
  - `useFamilyData(api): { snap: FamilySnapshot | null; reload(): Promise<void> }` – loads, subscribes, reloads on change (debounce 300 ms).
  - `useOnline(liveFromApi: boolean): boolean` – `navigator.onLine && live`, listening to `online`/`offline`.
  - `route.ts`: `useRoute(): Route` with `Route = 'dzis' | 'kalendarz' | 'leki' | 'apteczka' | 'ustawienia'` from `location.hash` (`#/dzis` default); `go(r: Route)`.
  - `platform.ts`: `isIos(ua?: string): boolean`, `isStandalone(): boolean`.
  - `format.ts`: `fmtTime(iso: string): HHMM` (Warsaw), `fmtDayHeading(date: ISODate): string` → `'czwartek, 18 grudnia'` via `Intl.DateTimeFormat('pl-PL', {weekday:'long', day:'numeric', month:'long', timeZone:'Europe/Warsaw'})`.
- App flow: iOS && !standalone → `InstallGuide` (steps: 1. „Stuknij Udostępnij ⬆”, 2. „Wybierz »Do ekranu początkowego«”, 3. „Otwórz aplikację z ikony”); no session → `Login` (email → „Wyślij kod” → 6–8-digit code → „Zaloguj”; errors: `'Nieprawidłowy kod. Spróbuj ponownie.'`); no member → `Onboarding` (display name field „Jak mają Cię widzieć inni? (np. Mama)” + two buttons „Załóż rodzinę” / „Mam kod zaproszenia”; after create: `ChildrenEditor` „Dodaj dziecko” with name + colour palette, then invite code shown „Kod dla drugiego rodzica: 123456 (ważny 24 h)”); else main app with `TabBar` (Dziś, Kalendarz, Leki, Apteczka) and a gear button to Ustawienia.

- [ ] **Step 1: Write failing tests:**
  - `mappers.test.ts`: `rowToMedication` maps `min_interval_minutes`→`minIntervalMinutes` etc.; `rowToSchedule` keeps `weekdays: null`.
  - `install.test.tsx` (**Review Focus 5**): with iOS user agent and not standalone, `<App/>` shows `'Do ekranu początkowego'` and **not** the email field.
  - `onboarding.test.tsx`: fake backend, user with no member → type „Mama”, click „Załóż rodzinę”, add child „Zosia” → invite code of 6 digits visible; second fake user joins with that code → both `loadAll()` return the same `children`; wrong code → text `'Kod jest nieprawidłowy albo wygasł.'`.
- [ ] **Steps 2–5:** FAIL → implement (supabaseApi maps RPC exceptions to the error codes above) → PASS (`npm test`, `npm run typecheck`) → commit “feat(app): logowanie, rodzina, instrukcja instalacji”.

### Task 11: Today screen – scheduled doses

**Files:**
- Create: `src/screens/Today.tsx`, `src/components/DoseRow.tsx`
- Test: `tests/ui/today.test.tsx`

**Interfaces:**
- Consumes: `plannedDosesForDate`, `doseStatus`, `findEvent`, `canUndo`, `lateCount`, `isExpired`, `FamilyApi`, `useOnline`.
- Produces: `<Today snap api online now />` (`now` injected for tests; app passes a clock ticking every 30 s).

Behaviour and copy: heading `"Dziś, {fmtDayHeading}"`; doses grouped by child (child colour dot + name), sorted by time; each row `"{HH:mm}  {med}  {dose}"`; statuses: upcoming/late → buttons „Podane” and „Pomiń”, late adds orange label „Spóźniona”; given → `"✓ Podane – {member} {HH:mm}"`; skipped → `"Pominięte – {member} {HH:mm}"`; own event within 10 min → „Cofnij”. Conflict → toast `"Ta dawka została już podana przez {member} o {HH:mm}"`. Offline → banner `"Brak połączenia – nie można teraz oznaczać dawek"` and all action buttons disabled. Dose of a medication linked to an expired cabinet item shows `"⚠ Lek w apteczce jest przeterminowany"`. Section at the bottom: expired cabinet items `"⚠ Apteczka: {name} – termin ważności minął"`. No doses → „Na dziś nie ma zaplanowanych dawek.” App sets `navigator.setAppBadge?.(lateCount)` whenever data changes.

- [ ] **Step 1: Write failing tests** (fake backend, two members Mama/Tata, Zosia, Antybiotyk 5 ml 08:00/14:00/20:00, now = 2026-12-18 13:30Z (14:30 local)):
  - 08:00 and 14:00 show „Spóźniona”; 20:00 does not.
  - Mama clicks „Podane” at 14:00 → row shows `'✓ Podane – Mama 14:30'` on Mama's screen and, after realtime notify, on Tata's screen (render both with the same backend).
  - Tata's stale screen (no reload) clicks „Podane” on the same dose → toast `'Ta dawka została już podana przez Mama o 14:30'`, store has one event. (**Review Focus 1**)
  - „Cofnij” visible for Mama, not for Tata; after click the dose is unmarked.
  - `setLive(false)` → banner text present and „Podane” buttons disabled. (**Review Focus 4**)
  - Linked expired cabinet item → warning text visible.
- [ ] **Steps 2–5:** FAIL → implement → PASS → commit “feat(app): ekran Dziś”.

### Task 12: As-needed doses – „Podaj teraz”

**Files:**
- Create: `src/screens/GiveNowSheet.tsx`; modify `src/screens/Today.tsx`
- Test: `tests/ui/give-now.test.tsx`

**Interfaces:**
- Consumes: `prnCheck`, `sameMedicine`, `formatRemaining`, `isExpired`, `FamilyApi.givePrn/undoPrn`.
- Produces: `<GiveNowSheet snap api now onClose />`.

Flow: big button „💊 Podaj teraz” on Today (disabled offline) → choose child (skipped if only one) → choose medicine: list of PRN medications for that child, then cabinet items (expired ones marked „⚠ Przeterminowany”) → dose field pre-filled from the last PRN dose of that medicine for that child (else the medication's `dose`) → time: chips „Teraz”, „15 min temu”, „30 min temu”, „1 h temu” → „Zapisz”. If `tooSoon` or `overDailyLimit`, before saving show a confirm panel: `"Ostatnia dawka: {HH:mm} ({member}), {formatRemaining(now-last)} temu. Minimalny odstęp: {formatRemaining(interval)}. Na pewno podać?"` and/or `"W ciągu ostatnich 24 h podano już {count} z {max} dawek. Na pewno podać?"` with buttons „Tak, podaj” / „Anuluj”. Today section „Podane doraźnie (24 h)”: rows `"{HH:mm}  {name} {dose} – {member}"`, plus `"⏱ następna możliwa za {formatRemaining}"` or `"można podać"` when an interval is set; „Cofnij” within 10 min for own entries.

- [ ] **Step 1: Write failing tests:** Nurofen PRN (interval 360, max 4) given by Mama at 02:10 local; now 04:10 local; Tata opens sheet, picks Nurofen → confirm text contains `'Ostatnia dawka: 02:10 (Mama), 2 h temu'` and `'Minimalny odstęp: 6 h'`; „Anuluj” saves nothing; „Tak, podaj” saves one PRN dose. Today shows `'⏱ następna możliwa za 4 h'` before Tata's dose. Picking an expired cabinet item shows `'⚠ Przeterminowany'`. „15 min temu” stores `givenAt = now - 15 min`.
- [ ] **Steps 2–5:** FAIL → implement → PASS → commit “feat(app): dawki doraźne”.

### Task 13: Medications list and form

**Files:**
- Create: `src/screens/Medications.tsx`, `src/screens/MedicationForm.tsx`
- Test: `tests/ui/medications.test.tsx`

**Interfaces:**
- Consumes: `FamilyApi.saveMedication/endMedication`, current open schedule = the one with `validTo === null`.

List grouped by child, sections „Aktualne” and „Zakończone”; each row `"{name} · {dose}"` + plan summary (`"codziennie 08:00, 20:00"`, `"pn, śr · 08:00"`, `"w razie potrzeby"`) and end date `"do 24.12"` when set. Form fields per spec §5.3 / §5.3a: Dziecko, Nazwa, Rodzaj (Lek/Suplement), Dawka (text with chips `ml, tabletka, kropla, kapsułka, saszetka` that append the unit), toggle „W razie potrzeby (doraźnie)”; when off: Godziny (list of time inputs, „+ Dodaj godzinę”), Dni (Codziennie / wybrane: pn wt śr czw pt sob nd), Od (default today), Do (optional); when on: „Minimalny odstęp (godziny)”, „Maks. dawek na dobę”, with hint „Wartości wpisuje rodzic – aplikacja nie podpowiada dawkowania.”; Notatka; Powiązanie z apteczką (select). Validation copy: `'Podaj nazwę'`, `'Podaj dawkę'`, `'Dodaj co najmniej jedną godzinę'`. Edit of an existing scheduled medication shows note „Zmiana planu obowiązuje od teraz. Historia podanych dawek się nie zmienia.” Button „Zakończ przyjmowanie” with confirm.

- [ ] **Step 1: Write failing tests:** creating „Antybiotyk”, 5 ml, 08:00 + 20:00, Od today, Do +6 days → `saveMedication` called with `schedule.times ['08:00','20:00']`, `weekdays null`, `endDate` today+6; PRN toggle hides Godziny and sends `schedule: null`, `isPrn true`, `minIntervalMinutes 360` from „6”; empty name shows `'Podaj nazwę'`; „Zakończ przyjmowanie” moves the item to „Zakończone”.
- [ ] **Steps 2–5:** FAIL → implement → PASS → commit “feat(app): leki i dawkowanie”.

### Task 14: Calendar

**Files:**
- Create: `src/screens/Calendar.tsx`
- Test: `tests/ui/calendar.test.tsx`

**Interfaces:**
- Consumes: `plannedDosesForDate`, `dayStatus`, `DoseRow` (read-only mode, shows who/when), PRN list for the day.

Month grid (Mon-first, Polish weekday initials `pn wt śr cz pt so nd`, month title `'grudzień 2026'`), arrows ‹ › to change month; dot per day: `ok` green, `missed` red, `planned` grey, `none` no dot. Child filter chips when >1 child. Tapping a day shows its doses (status text as in Today, read-only) and the PRN doses of that day marked „doraźnie”.

- [ ] **Step 1: Write failing tests:** with events, 17.12 all given → cell has `data-status="ok"`; 16.12 one unmarked → `"missed"`; 19.12 → `"planned"`; clicking 17.12 lists `'✓ Podane – Tata 08:05'`; child filter hides other child's doses.
- [ ] **Steps 2–5:** FAIL → implement → PASS → commit “feat(app): kalendarz”.

### Task 15: Medicine cabinet

**Files:**
- Create: `src/screens/Cabinet.tsx`, `src/screens/CabinetItemForm.tsx`, `src/components/TagInput.tsx`
- Test: `tests/ui/cabinet.test.tsx`

**Interfaces:**
- Consumes: `filterCabinet`, `isExpired`, `TAG_SUGGESTIONS`, `FamilyApi.saveCabinetItem/deleteCabinetItem`.

Search field „Szukaj”, tag chips (all tags in use), list rows `"{name}"`, `"ważny do 12.01.2027"` and tags; expired rows red with `"Przeterminowany"`. Form: Nazwa, Data ważności (date input), Tagi (`TagInput`: free text + suggestions), Notatka; buttons „Zapisz”, „Usuń” (confirm „Usunąć {name} z apteczki?”). Validation: `'Podaj nazwę'`, `'Podaj datę ważności'`.

- [ ] **Step 1: Write failing tests:** add „Nurofen (syrop)” 2026-12-18 with tag „gorączka” (today 2026-12-18) → row shows `'Przeterminowany'`; tag chip „gorączka” filters; search „nuro” finds it; delete with confirm removes it.
- [ ] **Steps 2–5:** FAIL → implement → PASS → commit “feat(app): apteczka”.

### Task 16: Settings, push subscription, service worker, icons

**Files:**
- Create: `src/screens/Settings.tsx`, `src/lib/push.ts`, `src/sw.ts`, `public/icon.svg`, generated `public/icons/*`; modify `vite.config.ts`, `src/screens/Today.tsx` (notification banner)
- Test: `tests/ui/settings.test.tsx`, `tests/ui/push.test.ts`

**Interfaces:**
- Produces (`push.ts`): `pushState(): Promise<'unsupported' | 'denied' | 'off' | 'on'>`; `enablePush(api: FamilyApi, vapidPublicKey: string): Promise<'on' | 'denied' | 'unsupported'>` (must be called from a click handler; requests permission, subscribes with `userVisibleOnly: true`, saves via `savePushSubscription`); `urlBase64ToUint8Array(s: string): Uint8Array`.
- `sw.ts` (vite-plugin-pwa `injectManifest`): precache; `push` → `showNotification(title, { body, tag, data: { url }, icon, badge: icon })` and `navigator.setAppBadge?.(badge)` (clear when 0); `notificationclick` → focus an existing client and navigate to `url`, else `openWindow`.
- Manifest: name „Leki dziecka”, short_name „Leki”, `display: 'standalone'`, `theme_color '#2B8FD6'`, `background_color '#FFFFFF'`, `lang 'pl'`, start_url `'./#/dzis'`. Icons from `public/icon.svg` (white capsule on `#2B8FD6`) via `npx @vite-pwa/assets-generator` (192, 512, maskable, apple-touch-icon 180).

Settings sections: „Ty” (display name edit, „Wyloguj”); „Rodzina” (members list, „Usuń” with confirm, „Utwórz kod zaproszenia” → code + expiry); „Dzieci” (`ChildrenEditor`); „Powiadomienia” (status `"Powiadomienia na tym telefonie: włączone"` / `"wyłączone"` / `"zablokowane – włącz je w ustawieniach telefonu"` / `"Ten telefon nie obsługuje powiadomień – dodaj aplikację do ekranu początkowego"`, buttons „Włącz powiadomienia” and „Wyślij próbne powiadomienie” → toast `"Wysłano na {n} urządzenie(a)"`); „Jak dodać do ekranu początkowego” (iPhone and Android instructions). Today shows a persistent banner `"Powiadomienia są wyłączone na tym telefonie. Włącz je w Ustawieniach."` when `pushState() !== 'on'`.

- [ ] **Step 1: Write failing tests:** `urlBase64ToUint8Array('AQID')` → `[1,2,3]`; with `Notification.permission='denied'` stub → status text `'zablokowane – włącz je w ustawieniach telefonu'`; „Utwórz kod zaproszenia” shows 6 digits; „Wyślij próbne powiadomienie” calls `sendTestPush` and shows `'Wysłano na 1 urządzenie(a)'`; Today shows the notification banner when state is `'off'`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS; `npm run build` → `dist/sw.js` and `dist/manifest.webmanifest` exist.
- [ ] **Step 5:** Visual check: `npm run preview` + Playwright screenshots (390×844) of Today, Kalendarz, Apteczka with fake data (`?demo=1` loads `createFakeBackend` with sample data – only in dev builds, `import.meta.env.DEV`) → colours match the palette, buttons ≥48 px.
- [ ] **Step 6:** Commit “feat(app): ustawienia, powiadomienia, PWA”.

### Task 17: Deployment and owner's guide

**Files:**
- Create: `.github/workflows/deploy.yml`, `scripts/apply-sql.mjs`, `scripts/configure-auth.mjs`, `PRZEWODNIK.md`; modify `vite.config.ts` (`base: process.env.VITE_BASE ?? '/'`)

**Interfaces:**
- `apply-sql.mjs <file...>`: POST each file's SQL to `https://api.supabase.com/v1/projects/$SUPABASE_PROJECT_REF/database/query` with `Authorization: Bearer $SUPABASE_ACCESS_TOKEN`; prints OK/ERROR per file; exits 1 on error.
- `configure-auth.mjs`: PATCH `/v1/projects/$REF/config/auth` setting `site_url` to the Pages URL, `mailer_subjects_magic_link: 'Kod logowania – Leki dziecka'`, `mailer_templates_magic_link_content` containing `{{ .Token }}` (Polish text „Twój kod logowania: {{ .Token }}”), `mailer_otp_exp: 600`.
- `deploy.yml`: on push to `main`: `npm ci`, `npm test`, `npm run build` with `VITE_BASE=/<repo>/`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY` from repository variables; deploy with `actions/deploy-pages`.

- [ ] **Step 1:** Owner actions (guided in chat, recorded in PRZEWODNIK.md): create GitHub repository (offered via the repository form), create Supabase account + project (region Frankfurt), create a Supabase access token and save it through the secure credential form for `api.supabase.com`.
- [ ] **Step 2:** Generate VAPID keys (`npx web-push generate-vapid-keys`) and a random `TICK_SECRET`; set function secrets (`npx supabase secrets set --project-ref …`), deploy functions (`npx supabase functions deploy tick --no-verify-jwt --use-api`, `npx supabase functions deploy test-push --use-api`).
- [ ] **Step 3:** `node scripts/apply-sql.mjs supabase/migrations/*.sql supabase/setup/cron.sql` → all OK; `node scripts/configure-auth.mjs` → OK.
- [ ] **Step 4:** Set repository variables, enable Pages (source: GitHub Actions), push → workflow green; open the Pages URL → login screen (or install guide on iPhone).
- [ ] **Step 5:** Write `PRZEWODNIK.md` (Polish, no jargon): installing on iPhone and Android, logging in, creating the family and inviting the second parent, turning on notifications and sending a test, adding medicines, „Podaj teraz”, apteczka, what to do when reminders stop (check banner, test button), waking a paused Supabase project, what each free service is for.
- [ ] **Step 6: Acceptance on real phones** with the owner (checklist in PRZEWODNIK.md): both phones joined; test notification on both; medicine with a time 3 minutes ahead → reminder on both; mark on Android → iPhone shows „✓ Podane – …” within seconds and receives the „Podane przez” push; „Podaj teraz” → other phone notified; cabinet item expiring today (after 09:00) → push; offline (airplane mode) → buttons disabled.
- [ ] **Step 7:** Commit “chore: wdrożenie i przewodnik”; push.
