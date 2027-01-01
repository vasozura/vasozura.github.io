-- DESIGN ONLY, 2027-01-01. See ../PAID_DOWNLOADS.md.
-- Not in supabase/migrations. Do not run against production.
-- Preview transaction always rolls back. No existing rows are rewritten/deleted.
begin;

-- Fail on a collision: never silently repurpose an existing bucket.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('paid-scores', 'paid-scores', false, 26214400, array['application/pdf']);

create table public.paid_score_products (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs(id) on delete restrict,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  object_key text not null unique,
  reviewed_at timestamptz not null,
  reviewed_by uuid not null references auth.users(id) on delete restrict,
  available boolean not null default false,
  created_at timestamptz not null default now(),
  check (object_key = id::text || '/' || sha256 || '.pdf')
);

-- Server creates pending rows and binds provider order IDs. One order = one PDF.
-- Price/currency are a server checkout snapshot, never accepted from the browser.
create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  product_id uuid not null references public.paid_score_products(id) on delete restrict,
  provider text not null check (provider ~ '^[a-z0-9_-]{1,64}$'),
  merchant_account text not null check (length(merchant_account) between 1 and 200),
  provider_order_id text check (length(provider_order_id) between 1 and 200),
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'refunded', 'chargeback', 'revoked')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, merchant_account, provider_order_id),
  -- The composite key binds webhook receipts to the purchase's provider/account.
  unique (id, provider, merchant_account),
  check (status <> 'paid' or (provider_order_id is not null and paid_at is not null))
);
create index purchases_user_created_idx on public.purchases (user_id, created_at desc);

-- Minimal committed receipt, inserted atomically with the purchase transition.
-- Invalid/unmapped events are not receipt rows; restrict/redact operational logs.
create table public.paid_score_webhook_events (
  provider text not null,
  merchant_account text not null,
  event_id text not null check (length(event_id) between 1 and 200),
  purchase_id uuid not null,
  reconciled_status text not null
    check (reconciled_status in ('pending', 'paid', 'refunded', 'chargeback', 'revoked')),
  received_at timestamptz not null default now(),
  primary key (provider, merchant_account, event_id),
  foreign key (purchase_id, provider, merchant_account)
    references public.purchases(id, provider, merchant_account) on delete restrict
);

alter table public.paid_score_products enable row level security;
alter table public.purchases enable row level security;
alter table public.paid_score_webhook_events enable row level security;

-- Revoke inherited/default API grants explicitly. No client write policies.
revoke all on public.paid_score_products, public.purchases,
  public.paid_score_webhook_events from public, anon, authenticated;
grant select on public.purchases to authenticated;
create policy "Buyers read their own purchases" on public.purchases
  for select to authenticated using ((select auth.uid()) = user_id);

-- Trusted backend only; service_role bypasses RLS. Function logic must authorize.
grant select, insert, update on public.paid_score_products, public.purchases
  to service_role;
grant select, insert on public.paid_score_webhook_events to service_role;
revoke delete on public.paid_score_products, public.purchases,
  public.paid_score_webhook_events from service_role;
revoke update on public.paid_score_webhook_events from service_role;

-- Deliberately NO storage.objects policies for paid-scores.
-- Inspect all existing permissive policies in staging before accepting this draft.
-- The later service-only webhook RPC must implement transactional/idempotent state
-- transitions and terminal revocation. Constraints alone do not implement them.

rollback;
