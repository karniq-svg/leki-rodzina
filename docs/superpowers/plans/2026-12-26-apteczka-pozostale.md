# Apteczka „Pozostałe” – plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A „Pozostałe (N)” chip in the cabinet that shows items without tags.
**Architecture:** `filterCabinet` gets an `untagged` option; Cabinet keeps one filter state (a tag, „Pozostałe”, or none).
**Tech Stack:** shared TS domain, React 19, Vitest.
**Spec:** docs/superpowers/specs/2026-12-26-apteczka-pozostale-design.md

## Global Constraints
- Copy (exact): chip text `Pozostałe (N)`; it is the last chip in the group labelled „Tagi”.
- Not stored, not suggested as a tag.

## Review Focus
1. All items tagged → chip gone and an active „Pozostałe” filter is cleared (not an empty list). Test in Task 1.
2. A real tag named „pozostałe” must not be confused with the chip. Test in Task 1.
3. Search text and „Pozostałe” combine. Test in Task 1.
4. No tags at all → no chip. Test in Task 1.
5. Selecting a tag after „Pozostałe” switches the filter (only one active). Test in Task 1.

---

### Task 1: Filter and chip
**Files:** `supabase/functions/_shared/domain/expiry.ts`, `src/screens/Cabinet.tsx`, `PRZEWODNIK.md`; tests `tests/domain/expiry.test.ts`, `tests/ui/cabinet.test.tsx`.
**Produces:** `filterCabinet(items, q: { text: string; tag: string | null; untagged?: boolean })`.
- [ ] Failing tests: domain `untagged filter keeps only items without tags, and combines with search`; UI `„Pozostałe (N)” shows items without tags and a second tap clears it`, `the chip disappears and the filter clears when every item has a tag`, `no chip when no item has a tag`, `a real tag named „pozostałe” is a separate chip`, `picking a tag after „Pozostałe” switches the filter`.
- [ ] Implement; `npm test`, typecheck, build, screenshot. Commit.
