-- Global, server-only throttle for shared third-party API keys.
create table public.liveos_provider_rate_limits (
  provider text primary key,
  request_timestamps timestamptz[] not null default '{}'::timestamptz[],
  updated_at timestamptz not null default now(),
  constraint liveos_provider_rate_limits_provider_check
    check (provider in ('you_web_search'))
);

alter table public.liveos_provider_rate_limits enable row level security;
revoke all on public.liveos_provider_rate_limits from public, anon, authenticated;
grant all on public.liveos_provider_rate_limits to service_role;

create or replace function public.consume_liveos_provider_rate_limit(
  p_provider text,
  p_limit integer default 10,
  p_window_ms integer default 1000
)
returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_count integer;
begin
  if p_provider <> 'you_web_search' then
    raise exception 'Unsupported provider' using errcode = '22023';
  end if;

  if p_limit < 1 or p_limit > 1000 or p_window_ms < 1 or p_window_ms > 60000 then
    raise exception 'Invalid rate limit configuration' using errcode = '22023';
  end if;

  insert into public.liveos_provider_rate_limits (
    provider, request_timestamps, updated_at
  )
  values (p_provider, array[v_now], v_now)
  on conflict (provider) do update
  set
    request_timestamps = (
      select coalesce(array_agg(request_at order by request_at), '{}'::timestamptz[])
      from unnest(
        public.liveos_provider_rate_limits.request_timestamps || array[v_now]
      ) as request_at
      where request_at > v_now - (p_window_ms * interval '1 millisecond')
    ),
    updated_at = v_now
  returning cardinality(request_timestamps)
  into v_count;

  return v_count <= p_limit;
end;
$$;

revoke all on function public.consume_liveos_provider_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_liveos_provider_rate_limit(text, integer, integer)
  to service_role;

comment on table public.liveos_provider_rate_limits is
  'Private global rolling-window counters for shared third-party API keys.';

comment on function public.consume_liveos_provider_rate_limit(text, integer, integer) is
  'Atomically enforces provider-wide rolling request limits. Execute is restricted to service_role.';
