-- 0001_initial_schema.sql
-- Cadenza core database schema, indexes, and strict RLS policies.

CREATE SCHEMA IF NOT EXISTS private;

-- Updated-at trigger helper in private schema (not exposed to Data API)
CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Auto-create profile row when a new auth user signs up
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, display_name)
  VALUES (
    NEW.id,
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name', '')), '')
  )
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 1. profiles
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  birth_year smallint CHECK (birth_year IS NULL OR (birth_year >= 1920 AND birth_year <= 2020)),
  units text NOT NULL DEFAULT 'km' CHECK (units IN ('km', 'mi')),
  timezone text NOT NULL DEFAULT 'Asia/Jakarta',
  locale text NOT NULL DEFAULT 'id',
  parq_cleared boolean NOT NULL DEFAULT false,
  parq_flagged boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

-- 2. goals
CREATE TABLE public.goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  distance_m integer NOT NULL CHECK (distance_m > 0),
  race_date date,
  target_time_s integer CHECK (target_time_s IS NULL OR target_time_s > 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_goals_user_status_date ON public.goals (user_id, status, race_date);

-- 3. fitness_snapshots
CREATE TABLE public.fitness_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  weekly_km_4w numeric(6,2) NOT NULL DEFAULT 0 CHECK (weekly_km_4w >= 0),
  longest_run_m integer NOT NULL DEFAULT 0 CHECK (longest_run_m >= 0),
  recent_race_distance_m integer CHECK (recent_race_distance_m IS NULL OR recent_race_distance_m > 0),
  recent_race_time_s integer CHECK (recent_race_time_s IS NULL OR recent_race_time_s > 0),
  vdot numeric(5,2) CHECK (vdot IS NULL OR (vdot >= 15 AND vdot <= 90)),
  hr_max smallint CHECK (hr_max IS NULL OR (hr_max >= 100 AND hr_max <= 230)),
  hr_rest smallint CHECK (hr_rest IS NULL OR (hr_rest >= 30 AND hr_rest <= 120)),
  captured_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_fitness_snapshots_user_captured ON public.fitness_snapshots (user_id, captured_at DESC);

-- 4. availability
CREATE TABLE public.availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  days_available smallint[] NOT NULL DEFAULT '{1,3,5,6}',
  long_run_day smallint NOT NULL DEFAULT 0 CHECK (long_run_day BETWEEN 0 AND 6),
  max_minutes_by_day jsonb NOT NULL DEFAULT '{}'::jsonb,
  risk_tolerance text NOT NULL DEFAULT 'normal' CHECK (risk_tolerance IN ('conservative', 'normal', 'aggressive')),
  include_strength boolean NOT NULL DEFAULT true,
  include_mobility boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER set_availability_updated_at
  BEFORE UPDATE ON public.availability
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- 5. plans
CREATE TABLE public.plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_id uuid NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  start_date date NOT NULL,
  end_date date NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  generator_version text NOT NULL DEFAULT 'v1',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);

CREATE INDEX idx_plans_user_status_start ON public.plans (user_id, status, start_date DESC);

-- 6. plan_weeks
CREATE TABLE public.plan_weeks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  week_index integer NOT NULL CHECK (week_index >= 1),
  phase text NOT NULL CHECK (phase IN ('base', 'build', 'peak', 'taper')),
  target_km numeric(6,2) NOT NULL CHECK (target_km >= 0),
  is_cutback boolean NOT NULL DEFAULT false,
  UNIQUE (plan_id, week_index)
);

CREATE INDEX idx_plan_weeks_user_plan ON public.plan_weeks (user_id, plan_id, week_index);

-- 7. sessions
CREATE TABLE public.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_week_id uuid NOT NULL REFERENCES public.plan_weeks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date date NOT NULL,
  type text NOT NULL CHECK (type IN (
    'easy', 'long_run', 'tempo', 'interval', 'hill_strides',
    'recovery', 'race', 'cross_training', 'strength', 'mobility', 'rest'
  )),
  title text NOT NULL,
  purpose text,
  planned_distance_m integer CHECK (planned_distance_m IS NULL OR planned_distance_m >= 0),
  planned_duration_s integer CHECK (planned_duration_s IS NULL OR planned_duration_s >= 0),
  structure jsonb NOT NULL DEFAULT '[]'::jsonb,
  target_pace_low_s integer CHECK (target_pace_low_s IS NULL OR target_pace_low_s > 0),
  target_pace_high_s integer CHECK (target_pace_high_s IS NULL OR target_pace_high_s > 0),
  target_rpe smallint CHECK (target_rpe IS NULL OR (target_rpe BETWEEN 1 AND 10)),
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'skipped', 'moved')),
  moved_from date,
  coach_note text,
  tips jsonb NOT NULL DEFAULT '[]'::jsonb
);

CREATE INDEX idx_sessions_user_date ON public.sessions (user_id, date);
CREATE INDEX idx_sessions_week_date ON public.sessions (plan_week_id, date);

-- 8. activities
CREATE TABLE public.activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('strava', 'fit_file', 'gpx_file', 'tcx_file', 'manual', 'garmin', 'coros')),
  external_id text NOT NULL,
  started_at timestamptz NOT NULL,
  distance_m integer NOT NULL CHECK (distance_m >= 0),
  moving_time_s integer NOT NULL CHECK (moving_time_s >= 0),
  avg_hr smallint CHECK (avg_hr IS NULL OR (avg_hr >= 30 AND avg_hr <= 240)),
  elevation_m numeric(7,2),
  trimp numeric(7,2),
  aerobic_decoupling_pct numeric(5,2),
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  matched_session_id uuid REFERENCES public.sessions(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, external_id)
);

CREATE INDEX idx_activities_user_started ON public.activities (user_id, started_at DESC);
CREATE INDEX idx_activities_matched_session ON public.activities (matched_session_id) WHERE matched_session_id IS NOT NULL;

-- 9. session_logs
CREATE TABLE public.session_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actual_distance_m integer CHECK (actual_distance_m IS NULL OR actual_distance_m >= 0),
  actual_duration_s integer CHECK (actual_duration_s IS NULL OR actual_duration_s >= 0),
  rpe smallint CHECK (rpe IS NULL OR (rpe BETWEEN 1 AND 10)),
  srpe numeric(8,2),
  feeling text CHECK (feeling IS NULL OR feeling IN ('great', 'good', 'okay', 'tired', 'pain')),
  notes text,
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'strava', 'file_import', 'offline_queue')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_session_logs_user_session ON public.session_logs (user_id, session_id);

-- 10. exercises (shared read-only catalog for authenticated users)
CREATE TABLE public.exercises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('strength', 'mobility', 'yoga', 'pilates', 'plyometrics')),
  body_part text,
  target_muscle text,
  muscles text[] NOT NULL DEFAULT '{}',
  level text NOT NULL DEFAULT 'beginner' CHECK (level IN ('beginner', 'intermediate', 'advanced')),
  equipment text[] NOT NULL DEFAULT '{}',
  instructions text NOT NULL,
  safety_notes text,
  media_url text,
  thumbnail_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_exercises_category_level ON public.exercises (category, level);

-- 11. integrations (OAuth tokens stored encrypted server-side)
CREATE TABLE public.integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('strava', 'garmin', 'coros')),
  external_user_id text NOT NULL,
  access_token_enc text NOT NULL,
  refresh_token_enc text NOT NULL,
  expires_at timestamptz NOT NULL,
  scope text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'error')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider)
);

CREATE TRIGGER set_integrations_updated_at
  BEFORE UPDATE ON public.integrations
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- 12. adaptations
CREATE TABLE public.adaptations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  reason text NOT NULL,
  before jsonb NOT NULL,
  after jsonb NOT NULL,
  accepted boolean
);

CREATE INDEX idx_adaptations_user_plan ON public.adaptations (user_id, plan_id, created_at DESC);

-- ==========================================
-- Enable RLS and define strict InitPlan policies
-- ==========================================

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'profiles', 'goals', 'fitness_snapshots', 'availability',
    'plans', 'plan_weeks', 'sessions', 'activities',
    'session_logs', 'integrations', 'adaptations'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);',
      tbl || '_select_own', tbl
    );

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);',
      tbl || '_insert_own', tbl
    );

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);',
      tbl || '_update_own', tbl
    );

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);',
      tbl || '_delete_own', tbl
    );
  END LOOP;
END;
$$;

-- Shared read-only exercises catalog
ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;

CREATE POLICY "exercises_select_authenticated"
  ON public.exercises
  FOR SELECT
  TO authenticated
  USING (true);
