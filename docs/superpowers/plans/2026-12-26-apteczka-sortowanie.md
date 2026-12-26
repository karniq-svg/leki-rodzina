# Apteczka sortowanie – plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Four sort modes for the cabinet and compact one-line rows.
**Architecture:** pure functions in `supabase/functions/_shared/domain/expiry.ts`; Cabinet renders a sort chip group, rows, and tag groups; the mode is kept in localStorage `leki.cabinetSort`.
**Tech Stack:** TS domain, React 19, Vitest.
**Spec:** docs/superpowers/specs/2026-12-26-apteczka-sortowanie-design.md

## Global Constraints
- Copy (exact): group label „Sortuj”, chips „Ważność”, „A–Z”, „Przeznaczenie”, „Ostatnio używane”; row date „do DD.MM.RRRR”; „użyty DD.MM”; last group „Pozostałe”.
- Polish collation: `localeCompare(…, 'pl')`.
- Rows ≥ 48 px.

## Review Focus
1. An unknown/old value in localStorage → falls back to „Ważność”. Test in Task 2.
2. A medicine linked to a cabinet item later unlinked/relinked → last-used reads the current link only (accepted). Test in Task 1 pins current-link behaviour.
3. Same last-used time or same name → stable order (then by expiry, then name). Test in Task 1.
4. Przeznaczenie + tag filter shows only that tag's group. Test in Task 2.
5. Very long name stays on one line (CSS ellipsis) – visual check in Task 2.

---

### Task 1: Domain sort, last-used and groups
**Produces:**
- `type CabinetSort = 'expiry' | 'name' | 'purpose' | 'recent'`
- `cabinetLastUsed(items: CabinetItem[], meds: Medication[], events: DoseEvent[], prnDoses: PrnDose[]): Map<string, string>` (item id → ISO instant of latest use; given events only)
- `sortCabinet(items, mode: Exclude<CabinetSort,'purpose'>, lastUsed): CabinetItem[]` ('purpose' items are sorted by expiry inside groups)
- `groupCabinetByTag(items): { tag: string | null; items: CabinetItem[] }[]` (tags pl A–Z, null = Pozostałe last, items by expiry)
- [ ] Failing tests in `tests/domain/expiry.test.ts`; implement; `npm test` + typecheck; commit.

### Task 2: Cabinet screen
**Files:** `src/screens/Cabinet.tsx`, `src/theme.css`, `PRZEWODNIK.md`; tests `tests/ui/cabinet.test.tsx`.
- [ ] Failing tests: sort chips switch order; choice survives a remount; bad stored value → Ważność; Przeznaczenie shows group headings and a two-tag item twice; with tag filter only that group; Ostatnio używane shows „użyty DD.MM”; row shows „do DD.MM.RRRR” and no note; expired row keeps „Przeterminowany” for screen readers.
- [ ] Implement; full suite, typecheck, build, screenshot (long name, expired, tags). Commit.
