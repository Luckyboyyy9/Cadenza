-- Store per-user smartwatch heart rate zones cleanly alongside fitness baseline
ALTER TABLE public.fitness_snapshots
  ADD COLUMN IF NOT EXISTS hr_zones jsonb,
  ADD COLUMN IF NOT EXISTS hr_zones_source text NOT NULL DEFAULT 'estimated';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'fitness_snapshots_hr_zones_source_check'
  ) THEN
    ALTER TABLE public.fitness_snapshots
      ADD CONSTRAINT fitness_snapshots_hr_zones_source_check
      CHECK (hr_zones_source IN ('smartwatch_intervals', 'custom', 'estimated'));
  END IF;
END $$;
