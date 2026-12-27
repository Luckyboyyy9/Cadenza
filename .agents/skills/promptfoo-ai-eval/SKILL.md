---
name: promptfoo-ai-eval
description: Automated LLM prompt evaluation, red-teaming against prompt injection, Strava/PII firewall verification, and non-medical Indonesian tone consistency adapted from KORA for Cadenza's AI Coach.
---

# Promptfoo AI Evaluation & Red-Teaming (Cadenza Edition)

Use this skill whenever modifying Coach prompts, `/api/coach/explain`, `/api/coach/quick-question`, `lib/coach/prompt-firewall.ts`, or `services/coach.service.ts` (including Wave 3 `FR-64` Interactive AI Coach).

## 1. Compliance Firewall & PII Scrubbing (Zero-Leak Rule)
- **Strava API Firewall (`AGENTS.md` Bagian 6):** Any activity with `provider = 'strava'` MUST be excluded before building outbound LLM context (`buildSanitizedCoachContext`, `buildSanitizedAutoReviewLlmContext`, `buildSanitizedWeeklyDigestLlmContext`).
- **PII / GPS / Notes Scrubbing:** Never include `userId`, `email`, `displayName`, GPS coordinates, or free-text user `notes` in outbound LLM prompts.
- **Provider Policy Allow-list:** Enforce `isProviderAllowedForAccount()` so unreviewed providers (e.g. OpenRouter for non-owner accounts) stay blocked unless explicitly approved in `LLM_REVIEWED_PROVIDERS`.

## 2. Prompt Injection & Output Hygiene
- Bound and sanitize user-supplied quick questions or custom queries before interpolation, stripping control characters and Unicode Tags (`U+E0000`–`U+E007F`).
- Validate every structured Coach response with `coachExplanationSchema` (Zod), stripping any leaked markdown images `![...](...)`, raw HTML, medical diagnoses, guaranteed finish promises, or emojis.
- Whenever LLM quota (`isMonthlyLlmBudgetExhausted()`) hits its ceiling or providers fail, deterministically fall back to local template copy without throwing errors.

## 3. Automated Regression Checks
- Keep scenarios covered in `tests/coach-firewall.test.ts` and re-run after any Coach/LLM change:
  ```bash
  npx vitest run tests/coach-firewall.test.ts && ./scripts/verify_all.sh
  ```
