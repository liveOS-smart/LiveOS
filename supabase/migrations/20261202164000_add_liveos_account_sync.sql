-- LiveOS: synchronize a user's chats and app preferences across signed-in devices.
-- Preferences are account-owned and only readable/writable by their authenticated owner.

create table if not exists public.liveos_user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.liveos_user_preferences enable row level security;

revoke all on table public.liveos_user_preferences from anon, public;
grant select, insert, update on table public.liveos_user_preferences to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'liveos_user_preferences'
      and policyname = 'Users can read their own LiveOS preferences'
  ) then
    create policy "Users can read their own LiveOS preferences"
      on public.liveos_user_preferences
      for select to authenticated
      using ((select auth.uid()) = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'liveos_user_preferences'
      and policyname = 'Users can create their own LiveOS preferences'
  ) then
    create policy "Users can create their own LiveOS preferences"
      on public.liveos_user_preferences
      for insert to authenticated
      with check ((select auth.uid()) = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'liveos_user_preferences'
      and policyname = 'Users can update their own LiveOS preferences'
  ) then
    create policy "Users can update their own LiveOS preferences"
      on public.liveos_user_preferences
      for update to authenticated
      using ((select auth.uid()) = user_id)
      with check ((select auth.uid()) = user_id);
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'liveos_ai_conversations'
  ) then
    alter publication supabase_realtime add table public.liveos_ai_conversations;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'liveos_user_preferences'
  ) then
    alter publication supabase_realtime add table public.liveos_user_preferences;
  end if;
end $$;
