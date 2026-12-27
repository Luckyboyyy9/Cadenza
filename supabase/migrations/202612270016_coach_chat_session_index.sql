CREATE INDEX IF NOT EXISTS idx_coach_chat_messages_session_id
  ON public.coach_chat_messages (session_id)
  WHERE session_id IS NOT NULL;
