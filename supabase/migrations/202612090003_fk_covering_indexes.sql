-- 0003_fk_covering_indexes.sql
-- Add covering indexes for foreign keys flagged by Supabase performance advisors.

CREATE INDEX idx_adaptations_plan_id ON public.adaptations (plan_id);
CREATE INDEX idx_plans_goal_id ON public.plans (goal_id);
CREATE INDEX idx_session_logs_session_id ON public.session_logs (session_id);
