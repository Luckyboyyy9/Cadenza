-- 0011_wellness_and_training_age.sql
-- Adds Intervals.icu morning recovery wellness fields (RHR, HRV, sleep),
-- runner training age fields to fitness_snapshots, and weekly vertical gain
-- targets to plan_weeks for Trail/Ultra periodization.

ALTER TABLE public.fitness_snapshots
  ADD COLUMN IF NOT EXISTS resting_hr_latest integer
    CHECK (resting_hr_latest IS NULL OR (resting_hr_latest >= 30 AND resting_hr_latest <= 140)),
  ADD COLUMN IF NOT EXISTS resting_hr_baseline integer
    CHECK (resting_hr_baseline IS NULL OR (resting_hr_baseline >= 30 AND resting_hr_baseline <= 140)),
  ADD COLUMN IF NOT EXISTS hrv_rmssd numeric(6,2)
    CHECK (hrv_rmssd IS NULL OR (hrv_rmssd >= 5 AND hrv_rmssd <= 300)),
  ADD COLUMN IF NOT EXISTS hrv_baseline numeric(6,2)
    CHECK (hrv_baseline IS NULL OR (hrv_baseline >= 5 AND hrv_baseline <= 300)),
  ADD COLUMN IF NOT EXISTS sleep_secs integer
    CHECK (sleep_secs IS NULL OR (sleep_secs >= 0 AND sleep_secs <= 86400)),
  ADD COLUMN IF NOT EXISTS wellness_date date,
  ADD COLUMN IF NOT EXISTS running_experience_months integer
    CHECK (running_experience_months IS NULL OR (running_experience_months >= 0 AND running_experience_months <= 600)),
  ADD COLUMN IF NOT EXISTS previous_longest_run_m integer
    CHECK (previous_longest_run_m IS NULL OR (previous_longest_run_m >= 0 AND previous_longest_run_m <= 200000));

ALTER TABLE public.plan_weeks
  ADD COLUMN IF NOT EXISTS target_elevation_m integer
    CHECK (target_elevation_m IS NULL OR (target_elevation_m >= 0 AND target_elevation_m <= 30000));
