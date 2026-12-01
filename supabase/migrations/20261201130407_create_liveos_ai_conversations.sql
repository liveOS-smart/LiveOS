-- LiveOS private AI chat conversations
create table if not exists public.liveos_ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Neue Unterhaltung',
  messages jsonb not null default '[]'::jsonb,
  gemini_interaction_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint liveos_ai_conversations_title_length check (char_length(title) between 1 and 120),
  constraint liveos_ai_conversations_messages_array check (jsonb_typeof(messages) = 'array')
);
create index if not exists liveos_ai_conversations_user_updated_idx
  on public.liveos_ai_conversations (user_id, updated_at desc);
alter table public.liveos_ai_conversations enable row level security;
drop policy if exists "Users can read their own LiveOS AI conversations" on public.liveos_ai_conversations;
create policy "Users can read their own LiveOS AI conversations" on public.liveos_ai_conversations for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can create their own LiveOS AI conversations" on public.liveos_ai_conversations;
create policy "Users can create their own LiveOS AI conversations" on public.liveos_ai_conversations for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their own LiveOS AI conversations" on public.liveos_ai_conversations;
create policy "Users can update their own LiveOS AI conversations" on public.liveos_ai_conversations for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete their own LiveOS AI conversations" on public.liveos_ai_conversations;
create policy "Users can delete their own LiveOS AI conversations" on public.liveos_ai_conversations for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.liveos_ai_conversations to authenticated;
revoke all on public.liveos_ai_conversations from anon;
