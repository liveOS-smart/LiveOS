alter table public.liveos_ai_conversations
  add column if not exists gemini_model text;
