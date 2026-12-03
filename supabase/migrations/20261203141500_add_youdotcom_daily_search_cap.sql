alter table public.liveos_provider_rate_limits
  add column day_started_at date not null default current_date,
  add column day_count integer not null default 0;

alter table public.liveos_provider_rate_limits
  add constraint liveos_provider_rate_limits_day_count_check
  check (day_count >= 0);

drop function public.consume_liveos_provider_rate_limit(text, integer, integer);

create function public.consume_liveos_provider_rate_limit(
  p_provider text,
  p_limit integer default 10,
  p_window_ms integer default 1000,
  p_daily_limit integer default 100
)
returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_count integer;
  v_day_count integer;
begin
  if p_provider <> 'you_web_search' then
    raise exception 'Unsupported provider' using errcode = '22023';
  end if;

  if p_limit < 1 or p_limit > 1000
     or p_window_ms < 1 or p_window_ms > 60000
     or p_daily_limit < 1 or p_daily_limit > 10000 then
    raise exception 'Invalid rate limit configuration' using errcode = '22023';
  end if;

  insert into public.liveos_provider_rate_limits (
    provider, request_timestamps, updated_at, day_started_at, day_count
  )
  values (p_provider, array[v_now], v_now, current_date, 1)
  on conflict (provider) do update
  set
    request_timestamps = (
      select coalesce(array_agg(request_at order by request_at), '{}'::timestamptz[])
      from unnest(
        public.liveos_provider_rate_limits.request_timestamps || array[v_now]
      ) as request_at
      where request_at > v_now - (p_window_ms * interval '1 millisecond')
    ),
    day_count = case
      when public.liveos_provider_rate_limits.day_started_at < current_date then 1
      else public.liveos_provider_rate_limits.day_count + 1
    end,
    day_started_at = current_date,
    updated_at = v_now
  returning cardinality(request_timestamps), day_count
  into v_count, v_day_count;

  return v_count <= p_limit and v_day_count <= p_daily_limit;
end;
$$;

revoke all on function public.consume_liveos_provider_rate_limit(text, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_liveos_provider_rate_limit(text, integer, integer, integer)
  to service_role;

comment on function public.consume_liveos_provider_rate_limit(text, integer, integer, integer) is
  'Atomically enforces You.com per-second and global daily request limits. Execute is restricted to service_role.';
