-- LiveOS private per-user AI rate limiting
create table if not exists public.liveos_ai_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  minute_started_at timestamptz not null default now(),
  minute_count integer not null default 0,
  day_started_at date not null default current_date,
  day_count integer not null default 0,
  updated_at timestamptz not null default now(),
  constraint liveos_ai_rate_limits_minute_count check (minute_count >= 0),
  constraint liveos_ai_rate_limits_day_count check (day_count >= 0)
);
alter table public.liveos_ai_rate_limits enable row level security;
revoke all on public.liveos_ai_rate_limits from anon, authenticated;
create or replace function public.consume_liveos_ai_quota(p_minute_limit integer default 20, p_daily_limit integer default 200)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare v_user_id uuid := auth.uid(); v_minute_count integer; v_day_count integer;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_minute_limit < 1 or p_minute_limit > 1000 or p_daily_limit < 1 or p_daily_limit > 10000 then raise exception 'Invalid quota configuration' using errcode = '22023'; end if;
  insert into public.liveos_ai_rate_limits (user_id,minute_started_at,minute_count,day_started_at,day_count,updated_at)
  values (v_user_id,now(),1,current_date,1,now())
  on conflict (user_id) do update set
    minute_count = case when public.liveos_ai_rate_limits.minute_started_at < now() - interval '1 minute' then 1 else public.liveos_ai_rate_limits.minute_count + 1 end,
    minute_started_at = case when public.liveos_ai_rate_limits.minute_started_at < now() - interval '1 minute' then now() else public.liveos_ai_rate_limits.minute_started_at end,
    day_count = case when public.liveos_ai_rate_limits.day_started_at < current_date then 1 else public.liveos_ai_rate_limits.day_count + 1 end,
    day_started_at = current_date, updated_at = now()
  returning minute_count,day_count into v_minute_count,v_day_count;
  return v_minute_count <= p_minute_limit and v_day_count <= p_daily_limit;
end; $$;
revoke all on function public.consume_liveos_ai_quota(integer,integer) from public, anon;
grant execute on function public.consume_liveos_ai_quota(integer,integer) to authenticated;
