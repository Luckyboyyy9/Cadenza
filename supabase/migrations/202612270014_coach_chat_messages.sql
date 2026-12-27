-- FR-64: Contextual Interactive AI Coach conversation history with 30-day retention & strict RLS

CREATE TABLE IF NOT EXISTS public.coach_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 4000),
  source text NOT NULL DEFAULT 'template' CHECK (source IN ('llm', 'template', 'safety_guard')),
  grounding_kind text NOT NULL DEFAULT 'measured_data' CHECK (
    grounding_kind IN ('measured_data', 'insufficient_data', 'general_guidance', 'safety_guard')
  ),
  data_period text,
  metrics_used jsonb NOT NULL DEFAULT '[]'::jsonb,
  session_id uuid REFERENCES public.sessions(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_coach_chat_messages_user_created
  ON public.coach_chat_messages (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_coach_chat_messages_user_expires
  ON public.coach_chat_messages (user_id, expires_at);

ALTER TABLE public.coach_chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "coach_chat_messages_select_own"
  ON public.coach_chat_messages
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "coach_chat_messages_insert_own"
  ON public.coach_chat_messages
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "coach_chat_messages_delete_own"
  ON public.coach_chat_messages
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);
