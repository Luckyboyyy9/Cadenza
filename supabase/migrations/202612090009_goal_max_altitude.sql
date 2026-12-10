-- Add max_altitude_m (meters above sea level) to goals for altitude adaptation safety (FR-50, FR-52)
ALTER TABLE public.goals ADD COLUMN IF NOT EXISTS max_altitude_m integer;
ALTER TABLE public.goals DROP CONSTRAINT IF EXISTS goals_max_altitude_m_check;
ALTER TABLE public.goals ADD CONSTRAINT goals_max_altitude_m_check CHECK (max_altitude_m IS NULL OR (max_altitude_m >= 0 AND max_altitude_m <= 9000));
