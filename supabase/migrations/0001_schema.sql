-- Proofly MVP schema
-- Run with: supabase db push   (or paste into the SQL editor in order)

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Core reference data
-- ---------------------------------------------------------------------------

create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  affiliate boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  verified boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  category text not null,
  brand_id uuid not null references public.brands(id) on delete restrict,
  shop_id uuid not null references public.shops(id) on delete restrict,
  image_url text,
  created_at timestamptz not null default now()
);

create index if not exists products_category_idx on public.products (category);
create index if not exists products_shop_idx on public.products (shop_id);
create index if not exists products_brand_idx on public.products (brand_id);

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  handle text not null unique,
  role text not null default 'user' check (role in ('user', 'moderator', 'admin', 'brand')),
  bio text not null default '',
  avatar_url text,
  human_approved boolean not null default false,
  trust_score integer not null default 0 check (trust_score between 0 and 100),
  tier text not null default 'new' check (tier in ('new', 'contributor', 'trusted', 'verified')),
  joined_at timestamptz not null default now()
);

create index if not exists profiles_role_idx on public.profiles (role);
create index if not exists profiles_trust_idx on public.profiles (trust_score desc);

-- ---------------------------------------------------------------------------
-- Reviews and community
-- ---------------------------------------------------------------------------

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  shop_id uuid not null references public.shops(id) on delete restrict,
  rating smallint not null check (rating between 1 and 5),
  outcome text not null check (outcome in ('worked', 'partly', 'didnt_work', 'looks_fake')),
  title text not null check (char_length(title) between 8 and 120),
  body text not null check (char_length(body) between 40 and 6000),
  duration_used text,
  price_paid text,
  delivery_days smallint check (delivery_days between 0 and 365),
  delivery_condition text,
  product_url text,
  disclosure boolean not null default false,
  status text not null default 'pending' check (status in ('published', 'pending', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reviews_status_created_idx on public.reviews (status, created_at desc);
create index if not exists reviews_product_idx on public.reviews (product_id);
create index if not exists reviews_user_idx on public.reviews (user_id);
create unique index if not exists reviews_one_per_user_product_idx
  on public.reviews (user_id, product_id)
  where status <> 'removed';

create table if not exists public.review_media (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews(id) on delete cascade,
  type text not null default 'image' check (type in ('image', 'video')),
  url text not null,
  position smallint not null default 0,
  screening_result text,
  created_at timestamptz not null default now()
);

create index if not exists review_media_review_idx on public.review_media (review_id);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 2 and 2000),
  status text not null default 'published' check (status in ('published', 'removed')),
  created_at timestamptz not null default now()
);

create index if not exists comments_review_idx on public.comments (review_id, created_at);

create table if not exists public.reactions (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('helpful', 'suspicious')),
  created_at timestamptz not null default now(),
  unique (review_id, user_id)
);

create index if not exists reactions_review_idx on public.reactions (review_id);

-- ---------------------------------------------------------------------------
-- Codes
-- ---------------------------------------------------------------------------

create table if not exists public.codes (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  code text not null,
  discount text not null,
  expires_at date,
  sponsored boolean not null default false,
  owner_id uuid references public.profiles(id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);

create unique index if not exists codes_shop_code_idx on public.codes (shop_id, lower(code));
create index if not exists codes_shop_idx on public.codes (shop_id);

create table if not exists public.code_votes (
  id uuid primary key default gen_random_uuid(),
  code_id uuid not null references public.codes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  worked boolean not null,
  created_at timestamptz not null default now(),
  unique (code_id, user_id)
);

create index if not exists code_votes_code_idx on public.code_votes (code_id);

-- ---------------------------------------------------------------------------
-- Trust and moderation
-- ---------------------------------------------------------------------------

create table if not exists public.trust_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('review', 'helpful', 'suspicious', 'violation', 'manual')),
  points integer not null default 0,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists trust_events_user_idx on public.trust_events (user_id, created_at desc);

create table if not exists public.badges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  badge_type text not null,
  awarded_at timestamptz not null default now(),
  approved_by uuid references public.profiles(id) on delete set null,
  unique (user_id, badge_type)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('review', 'comment', 'code')),
  target_id uuid not null,
  reason text not null,
  detail text not null default '',
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolution_note text,
  moderator_id uuid references public.profiles(id) on delete set null
);

create index if not exists reports_status_idx on public.reports (status, created_at desc);

create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_type text not null default 'review',
  target_id uuid,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists audit_events_created_idx on public.audit_events (created_at desc);

-- ---------------------------------------------------------------------------
-- Phase 2/3 revenue plumbing (kept out of the MVP UI)
-- ---------------------------------------------------------------------------

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  name text not null,
  status text not null default 'draft' check (status in ('draft', 'live', 'paused', 'ended')),
  starts_at date,
  ends_at date,
  budget_cents integer,
  created_at timestamptz not null default now()
);

create table if not exists public.ad_placements (
  id uuid primary key default gen_random_uuid(),
  page_type text not null,
  slot text not null,
  network text not null default 'adsense',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (page_type, slot)
);

-- ---------------------------------------------------------------------------
-- Moderation helper (used by RLS and triggers)
-- ---------------------------------------------------------------------------

create or replace function public.is_moderator(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = uid and role in ('moderator', 'admin')
  );
$$;

-- ---------------------------------------------------------------------------
-- Sign-up: create a profile for every auth user
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_handle text;
begin
  base_handle := lower(regexp_replace(
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, 'shopper'), '@', 1)),
    '[^a-zA-Z0-9]+', '', 'g'
  ));

  if base_handle is null or base_handle = '' then
    base_handle := 'shopper';
  end if;

  insert into public.profiles (id, display_name, handle)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data->>'full_name', ''),
      split_part(coalesce(new.email, 'Proofly shopper'), '@', 1)
    ),
    base_handle || '-' || substr(new.id::text, 1, 4)
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Status enforcement: authors cannot self-publish or change their own status
-- ---------------------------------------------------------------------------

create or replace function public.set_review_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  author_tier text;
begin
  select tier into author_tier from public.profiles where id = new.user_id;

  if new.status not in ('published', 'pending') then
    raise exception 'Invalid review status on insert';
  end if;

  if not public.is_moderator(auth.uid()) then
    new.status := case
      when author_tier in ('trusted', 'verified') then 'published'
      else 'pending'
    end;
  end if;

  return new;
end;
$$;

drop trigger if exists reviews_set_status on public.reviews;
create trigger reviews_set_status
before insert on public.reviews
for each row execute function public.set_review_status();

create or replace function public.protect_review_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_moderator(auth.uid()) then
    new.user_id := old.user_id;
    new.status := old.status;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists reviews_protect_fields on public.reviews;
create trigger reviews_protect_fields
before update on public.reviews
for each row execute function public.protect_review_fields();
