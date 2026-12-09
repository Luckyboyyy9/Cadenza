-- Allow Intervals.icu as a first-class free watch sync integration (Garmin/COROS/Suunto)
ALTER TABLE public.activities
  DROP CONSTRAINT IF EXISTS activities_provider_check;

ALTER TABLE public.activities
  ADD CONSTRAINT activities_provider_check
  CHECK (provider IN ('strava', 'fit_file', 'gpx_file', 'tcx_file', 'manual', 'garmin', 'coros', 'intervals_icu'));

ALTER TABLE public.integrations
  DROP CONSTRAINT IF EXISTS integrations_provider_check;

ALTER TABLE public.integrations
  ADD CONSTRAINT integrations_provider_check
  CHECK (provider IN ('strava', 'garmin', 'coros', 'intervals_icu'));
