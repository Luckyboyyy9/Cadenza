---
name: typescript-strict-contracts
description: TypeScript strictness, Zod validation, API contract safety, and elimination of unsafe any/boolean-trap patterns adapted for Cadenza.
---

# TypeScript Strict Contracts for Cadenza

Use this skill whenever writing or reviewing TypeScript in `lib/`, `app/`, and `components/`.

## 1. Zero Unsafe `any` & Strict Boundaries

- Never introduce `any` in `/lib/training`, `/lib/db`, `/lib/integrations`, `/lib/llm`, or React components (unless documented with an unavoidable reason per `AGENTS.md`).
- Narrow `unknown` errors with explicit type guards (`err instanceof Error`) instead of `catch (err: any)`.
- Validate **all** external inputs at runtime with **Zod**: onboarding forms, manual session logs, Strava webhooks/API payloads, `.fit/.gpx/.tcx` parsed outputs, and `/api/coach/explain` LLM JSON responses.

## 2. Avoid Boolean-Argument Traps

- Prefer named options objects over positional booleans in pure domain functions:
  ```ts
  // BAD
  formatPace(330, true, false);

  // GOOD
  formatPace(330, { unit: "km", includeUnit: true });
  ```
- Keep `/lib/training` functions 100% pure: accept `todayIso: string` / `startDate: string` as explicit parameters — never call `Date.now()` or `new Date()` implicitly inside training logic.

## 3. Discriminated Unions for Domain States

- Model session types, training phases, plan validation violations, and adaptation actions as strict discriminated unions so TypeScript enforces exhaustive handling across UI and engine code.
