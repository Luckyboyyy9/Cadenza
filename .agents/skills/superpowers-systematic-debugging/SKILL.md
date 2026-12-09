---
name: superpowers-systematic-debugging
description: Systematic debugging, root-cause tracing, TDD for /lib/training safety rules, and verification-before-completion workflow adapted for Cadenza.
---

# Superpowers: Systematic Debugging & Verification for Cadenza

Use this skill when diagnosing bugs, implementing `/lib/training` safety rules, or verifying any phase before completion.

## 1. The Iron Law of Root-Cause Debugging

**NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST.**

1. **Reproduce & Trace**: Follow the exact data path from Postgres/RLS → Server Action/Route Handler → `/lib/training` pure engine → React Component/CSS token.
2. **Check Sibling Call Sites**: When fixing a pattern (e.g., timezone handling, `data-theme` sync, contrast token usage, or Zod parsing), search the entire repo for sibling occurrences and fix them together.
3. **Never Symptom-Patch**: Never disable ESLint (`eslint-disable`), never relax a `validatePlan()` safety rule to make tests pass, and never hide a type mismatch with `as any`.

## 2. Test-Driven Development (TDD) for `/lib/training`

1. Write failing Vitest unit tests (both **pass** and **fail** cases for all 12 rules in `docs/TRAINING_LOGIC.md`) BEFORE writing implementation code.
2. Verify tests fail for the right reason, implement minimal clean logic, and confirm all tests pass.

## 3. Verification Before Completion Gate

Before declaring any Cadenza task complete:

1. Run `npm run format:check && npm run lint && npm run typecheck && npm run test && npm run build`.
2. For UI tasks: verify mobile (`360px` & `430px`) and desktop (`1280px`) in both light and dark modes with zero horizontal overflow and zero hardcoded hex in `.tsx`.
3. For DB/RLS tasks: run SQL RLS audit + `supabase_mcp` `get_advisors` + cross-user Vitest isolation test.
