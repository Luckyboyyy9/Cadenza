-- 0008_multi_race_and_terrain.sql
-- Adds Road vs Trail terrain attributes, Indonesian event name, and secondary tune-up/fun-run races to goals.

ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS surface text NOT NULL DEFAULT 'road' CHECK (surface IN ('road', 'trail')),
  ADD COLUMN IF NOT EXISTS elevation_gain_m integer CHECK (elevation_gain_m IS NULL OR (elevation_gain_m >= 0 AND elevation_gain_m <= 20000)),
  ADD COLUMN IF NOT EXISTS event_name text,
  ADD COLUMN IF NOT EXISTS secondary_races jsonb NOT NULL DEFAULT '[]'::jsonb;
