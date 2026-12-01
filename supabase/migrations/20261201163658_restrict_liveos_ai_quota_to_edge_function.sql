create or replace function public.consume_liveos_ai_quota(
  p_user_id uuid,
  p_minute_limit integer default 20,
  p_daily_limit integer default 200
)
returns boolean language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_minute_count integer; v_day_count integer;
begin
  if p_user_id is null then raise exception 'User id is required' using errcode = '22023'; end if;
  if p_minute_limit < 1 or p_minute_limit > 1000 or p_daily_limit < 1 or p_daily_limit > 10000 then
    raise exception 'Invalid quota configuration' using errcode = '22023';
  end if;
  insert into public.liveos_ai_rate_limits(user_id,minute_started_at,minute_count,day_started_at,day_count,updated_at)
  values(p_user_id,now(),1,current_date,1,now())
  on conflict(user_id) do update set
    minute_count = case when public.liveos_ai_rate_limits.minute_started_at < now() - interval '1 minute'
      then 1 else public.liveos_ai_rate_limits.minute_count + 1 end,
    minute_started_at = case when public.liveos_ai_rate_limits.minute_started_at < now() - interval '1 minute'
      then now() else public.liveos_ai_rate_limits.minute_started_at end,
    day_count = case when public.liveos_ai_rate_limits.day_started_at < current_date
      then 1 else public.liveos_ai_rate_limits.day_count + 1 end,
    day_started_at = current_date,
    updated_at = now()
  returning minute_count,day_count into v_minute_count,v_day_count;
  return v_minute_count <= p_minute_limit and v_day_count <= p_daily_limit;
end; $$;
revoke all on function public.consume_liveos_ai_quota(uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.consume_liveos_ai_quota(uuid,integer,integer) to service_role;
drop function if exists public.consume_liveos_ai_quota(integer,integer);
comment on function public.consume_liveos_ai_quota(uuid,integer,integer) is
  'Server-only atomic quota counter for LiveOS AI requests. Execute is restricted to service_role.';
