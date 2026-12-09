-- Optional per-user minimum run & long-run distance floors (NULL for standard defaults)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS min_run_distance_m integer CHECK (min_run_distance_m IS NULL OR (min_run_distance_m >= 1000 AND min_run_distance_m <= 30000)),
  ADD COLUMN IF NOT EXISTS min_long_run_distance_m integer CHECK (min_long_run_distance_m IS NULL OR (min_long_run_distance_m >= 3000 AND min_long_run_distance_m <= 45000));
