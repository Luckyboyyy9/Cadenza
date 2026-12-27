-- Wave 2 (FR-63): Persisted Race Preparation Checklists separated from training sessions

CREATE TABLE IF NOT EXISTS public.race_prep_checklists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_id uuid REFERENCES public.goals(id) ON DELETE CASCADE,
  race_key text NOT NULL,
  item_key text NOT NULL,
  completed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, race_key, item_key)
);

CREATE INDEX IF NOT EXISTS idx_race_prep_checklists_user_race
  ON public.race_prep_checklists (user_id, race_key);

CREATE INDEX IF NOT EXISTS idx_race_prep_checklists_goal_id
  ON public.race_prep_checklists (goal_id)
  WHERE goal_id IS NOT NULL;

CREATE TRIGGER set_race_prep_checklists_updated_at
  BEFORE UPDATE ON public.race_prep_checklists
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.race_prep_checklists ENABLE ROW LEVEL SECURITY;

CREATE POLICY "race_prep_checklists_select_own"
  ON public.race_prep_checklists
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "race_prep_checklists_insert_own"
  ON public.race_prep_checklists
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "race_prep_checklists_update_own"
  ON public.race_prep_checklists
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "race_prep_checklists_delete_own"
  ON public.race_prep_checklists
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);
