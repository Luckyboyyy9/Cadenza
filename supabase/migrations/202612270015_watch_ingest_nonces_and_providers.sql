-- FR-66: Anti-replay nonces for Apple Watch / Shortcut bridge + provider expansion (Fitbit, Apple Health) & sync diagnostics

ALTER TABLE public.activities
  DROP CONSTRAINT IF EXISTS activities_provider_check;

ALTER TABLE public.activities
  ADD CONSTRAINT activities_provider_check
  CHECK (
    provider IN (
      'strava',
      'fit_file',
      'gpx_file',
      'tcx_file',
      'manual',
      'garmin',
      'coros',
      'intervals_icu',
      'fitbit',
      'apple_health'
    )
  );

ALTER TABLE public.integrations
  DROP CONSTRAINT IF EXISTS integrations_provider_check;

ALTER TABLE public.integrations
  ADD CONSTRAINT integrations_provider_check
  CHECK (
    provider IN (
      'strava',
      'garmin',
      'coros',
      'intervals_icu',
      'fitbit',
      'apple_health'
    )
  );

ALTER TABLE public.integrations
  ADD COLUMN IF NOT EXISTS last_synced_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_sync_error text;

CREATE TABLE IF NOT EXISTS public.watch_ingest_nonces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nonce_hash text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '15 minutes'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, nonce_hash)
);

CREATE INDEX IF NOT EXISTS idx_watch_ingest_nonces_user_expires
  ON public.watch_ingest_nonces (user_id, expires_at);

ALTER TABLE public.watch_ingest_nonces ENABLE ROW LEVEL SECURITY;

CREATE POLICY "watch_ingest_nonces_select_own"
  ON public.watch_ingest_nonces
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "watch_ingest_nonces_insert_own"
  ON public.watch_ingest_nonces
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "watch_ingest_nonces_delete_own"
  ON public.watch_ingest_nonces
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);
