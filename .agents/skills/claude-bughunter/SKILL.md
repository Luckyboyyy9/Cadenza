---
name: claude-bughunter
description: Cadenza White-Box Security & Logic Bug Hunting Skill (adapted from KORA's Claude-BugHunter). Audits IDOR/RLS gaps, race conditions/TOCTOU, training safety invariant bypasses, LLM prompt injection & Strava exfiltration, and error leakage across Next.js API routes, services, and React UI.
---

# Cadenza BugHunter Methodology (adapted from KORA & `elementalsouls/Claude-BugHunter`)

## 4-Phase Workflow

1. **Think & Map Surface**
   - Enumerate Next.js App Router API endpoints (`app/api/**/route.ts`), Server Actions (`app/**/actions.ts`), service modules (`services/*.service.ts`), and client fetchers (`components/**/*.tsx`).
   - Verify every non-public route enforces `getAuthenticatedUser()` (returning HTTP 401 when null), and cron/webhook routes verify bearer secrets (`CRON_SECRET`) or provider signatures (`verifyStravaWebhook...`).

2. **Hunt Core Vulnerability Classes**
   - **IDOR / BOLA & RLS (`security-and-hardening`)**: Verify `.eq("user_id", user.id)` defense-in-depth on every Supabase query/update/delete, even with RLS enabled. Validate foreign-key inputs (like `sourceActivityId` or `sessionId`) belong to the authenticated user before referencing them.
   - **Race Conditions & TOCTOU**: Prevent duplicate activity imports (rely on `UNIQUE (provider, external_id)` + idempotent upsert), prevent double-submit mutations in React UI (`submitting`/`isBusy` guards), and keep offline sync mutations idempotent.
   - **Training Safety & Business Logic (`TRAINING_LOGIC.md`)**: Ensure all plan creations, edits (`POST /api/plan/edit-goal`), secondary race updates, and adaptations flow through `checkPlanFeasibility()`, `generatePlan()` / `adaptPlan()`, and the 12-rule `validatePlan()`. Never allow `NaN`, `Infinity`, impossible GPS pace spikes (`< 150 s/km`), or optical HR lock spikes (`> 220 bpm` / `< 30 bpm`) to corrupt metrics or PRs.
   - **LLM Injection & Strava Compliance Firewall**: Ensure zero `provider = 'strava'` activities, raw GPS coordinates, user emails/names, or private free-text `notes` ever reach outbound LLM payloads (`/api/coach/*`, `services/coach.service.ts`), strip Unicode Tags blocks (`U+E0000`–`U+E007F`), and validate every LLM output with Zod + deterministic fallback.
   - **Error Leakage**: Never return raw Supabase/PostgreSQL error strings or stack traces on HTTP 4xx/5xx responses; return sanitized Indonesian user messages.

3. **False-Positive Gate**
   - Confirm root cause and state impact in actual files, write a reproducing regression test in `tests/`, and apply the minimal clean fix.

4. **Ship & Verify**
   - Run `./scripts/verify_all.sh` (which executes `security_audit.py`, `check_css_tokens.py`, `check_ui_hygiene.py`, Prettier, ESLint, `tsc --noEmit`, Vitest unit & live RLS suites, and Next.js production build).
