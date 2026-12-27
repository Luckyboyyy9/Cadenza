-- Wave 1 (FR-65): Personal Running Milestones with strict RLS and source-activity preservation

CREATE TABLE IF NOT EXISTS public.personal_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  milestone_key text NOT NULL,
  category text NOT NULL CHECK (category IN (
    'first_run', 'first_5k', 'first_10k', 'first_21k', 'first_42k',
    'first_trail', 'longest_run', 'pb_5k', 'pb_10k', 'pb_21k',
    'consistency', 'custom'
  )),
  title text NOT NULL,
  description text,
  achieved_date date NOT NULL,
  source_activity_id uuid REFERENCES public.activities(id) ON DELETE SET NULL,
  source_type text NOT NULL DEFAULT 'manual' CHECK (source_type IN ('watch', 'manual')),
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, milestone_key)
);

CREATE INDEX IF NOT EXISTS idx_personal_milestones_user_date
  ON public.personal_milestones (user_id, achieved_date DESC);

CREATE INDEX IF NOT EXISTS idx_personal_milestones_source_activity
  ON public.personal_milestones (source_activity_id)
  WHERE source_activity_id IS NOT NULL;

CREATE TRIGGER set_personal_milestones_updated_at
  BEFORE UPDATE ON public.personal_milestones
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.personal_milestones ENABLE ROW LEVEL SECURITY;

CREATE POLICY "personal_milestones_select_own"
  ON public.personal_milestones
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "personal_milestones_insert_own"
  ON public.personal_milestones
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "personal_milestones_update_own"
  ON public.personal_milestones
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "personal_milestones_delete_own"
  ON public.personal_milestones
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);
