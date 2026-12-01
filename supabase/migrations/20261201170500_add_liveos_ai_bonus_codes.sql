-- Short-lived, one-time bonus codes. No browser role can query this table.
create table if not exists public.liveos_ai_bonus_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  redeemed_by uuid references auth.users(id) on delete restrict,
  redeemed_at timestamptz,
  redeemed_email text,
  redeemed_name text,
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete restrict,
  constraint liveos_ai_bonus_redemption_pair
    check ((redeemed_at is null and redeemed_by is null) or (redeemed_at is not null and redeemed_by is not null))
);

create index if not exists liveos_ai_bonus_active_user_idx
  on public.liveos_ai_bonus_codes (redeemed_by, redeemed_at desc)
  where redeemed_by is not null and redeemed_at is not null and revoked_at is null;

create unique index if not exists liveos_ai_bonus_one_active_per_user
  on public.liveos_ai_bonus_codes (redeemed_by)
  where redeemed_by is not null and redeemed_at is not null and revoked_at is null;

alter table public.liveos_ai_bonus_codes enable row level security;
revoke all on table public.liveos_ai_bonus_codes from public, anon, authenticated;
grant all on table public.liveos_ai_bonus_codes to service_role;
