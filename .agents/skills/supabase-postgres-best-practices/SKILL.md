---
name: supabase-postgres-best-practices
description: Official Supabase & PostgreSQL best practices adapted for Cadenza: RLS InitPlan optimization, explicit TO authenticated + WITH CHECK policies, composite/partial indexing, and N+1 elimination.
---

# Supabase & PostgreSQL Best Practices for Cadenza

Use this skill whenever writing or reviewing SQL migrations (`supabase/migrations/`), Supabase queries (`lib/db/`), RLS policies, or database advisors.

## 1. RLS Performance & Security (`security-rls-performance`)

- Enable RLS on **every** table in `public`.
- **Always specify `TO authenticated`** (never deprecated `auth.role()`) and **always wrap `auth.uid()` in `(SELECT auth.uid())`** inside `USING` and `WITH CHECK`:
  ```sql
  -- GOOD: InitPlan caches auth.uid() once per query, prevents BOLA & reassignment
  CREATE POLICY "sessions_select_own" ON public.sessions
    FOR SELECT TO authenticated
    USING ((SELECT auth.uid()) = user_id);

  CREATE POLICY "sessions_update_own" ON public.sessions
    FOR UPDATE TO authenticated
    USING ((SELECT auth.uid()) = user_id)
    WITH CHECK ((SELECT auth.uid()) = user_id);
  ```
- For shared read-only catalogs (e.g., `exercises`), grant `SELECT` explicitly `TO authenticated` while denying client writes (`INSERT`/`UPDATE`/`DELETE`).
- Never use `user_metadata` (`raw_user_meta_data`) in RLS or auth decisions.
- Never add `SECURITY DEFINER` to bypass a permission error; prefer `SECURITY INVOKER` and check `supabase_mcp` `get_advisors` after every migration.

## 2. Composite & Partial Indexing for Cadenza Hot Paths

Every user-owned table with RLS MUST have an index with `user_id` as the leading column:

- `profiles (user_id)` (unique)
- `goals (user_id, status, race_date)`
- `fitness_snapshots (user_id, captured_at DESC)`
- `plans (user_id, status, start_date DESC)`
- `plan_weeks (plan_id, week_index)` (unique)
- `sessions (user_id, date)` and `sessions (plan_week_id, date)` for `/today`, `/plan`, and 14-day PWA cache queries
- `activities (user_id, started_at DESC)` + `UNIQUE (provider, external_id)` for idempotent Strava/file sync and 30-day single-session spike checks
- `session_logs (user_id, session_id)`
- `integrations (user_id, provider)` (unique)
- `adaptations (plan_id, created_at DESC)`

## 3. Data Integrity & N+1 Prevention

- Use explicit foreign keys with `ON DELETE CASCADE` for user data deletion (UU PDP compliance).
- Combine independent Supabase reads with `Promise.all(...)` in Server Components / route handlers rather than sequential waterfalls.
- Generate strict TypeScript types (`lib/db/database.types.ts`) via `supabase_mcp` `generate_typescript_types` after schema changes.
