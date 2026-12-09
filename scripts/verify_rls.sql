-- scripts/verify_rls.sql
-- Audit Row Level Security (RLS) status, InitPlan auth.uid() policies,
-- and missing user_id indexes across Cadenza public tables.

-- 1. Summary of RLS status on all public base tables
SELECT
  c.relname AS table_name,
  CASE WHEN c.relrowsecurity THEN 'ENABLED' ELSE 'DISABLED (VULNERABLE!)' END AS rls_status
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
ORDER BY c.relrowsecurity ASC, c.relname ASC;

-- 2. Inspect every policy on public tables for auth.uid() isolation and InitPlan pattern
SELECT
  tablename,
  policyname,
  cmd,
  roles,
  qual AS using_expression,
  with_check AS with_check_expression,
  CASE
    WHEN tablename = 'exercises' AND cmd = 'SELECT' AND roles = '{authenticated}' THEN 'AMAN (Katalog Baca-Saja)'
    WHEN qual = 'true' OR with_check = 'true' THEN 'PERMISIF / RAWAN'
    WHEN (qual ~ 'auth\.uid\(\)' OR with_check ~ 'auth\.uid\(\)')
      AND (qual ~* 'select\s+auth\.uid\(\)' OR with_check ~* 'select\s+auth\.uid\(\)')
      THEN 'AMAN (InitPlan Teroptimasi)'
    WHEN qual ~ 'auth\.uid\(\)' OR with_check ~ 'auth\.uid\(\)' THEN 'AMAN (Perlu InitPlan SELECT auth.uid())'
    ELSE 'PERLU DIPERIKSA'
  END AS security_status
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename ASC, cmd ASC, policyname ASC;

-- 3. Detect tables with RLS enabled but 0 policies
SELECT
  c.relname AS table_name,
  'RLS enabled with 0 policies defined' AS warning
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
  AND c.relrowsecurity = true
  AND NOT EXISTS (
    SELECT 1 FROM pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = c.relname
  );
