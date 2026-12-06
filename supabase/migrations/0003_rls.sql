-- Row Level Security
-- Principle: published content is public; writes are owner-scoped; moderation
-- actions go through the security-definer functions in 0004.

alter table public.profiles enable row level security;
alter table public.shops enable row level security;
alter table public.brands enable row level security;
alter table public.products enable row level security;
alter table public.reviews enable row level security;
alter table public.review_media enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;
alter table public.codes enable row level security;
alter table public.code_votes enable row level security;
alter table public.trust_events enable row level security;
alter table public.badges enable row level security;
alter table public.reports enable row level security;
alter table public.audit_events enable row level security;
alter table public.campaigns enable row level security;
alter table public.ad_placements enable row level security;

-- Profiles ------------------------------------------------------------------
drop policy if exists "profiles are public" on public.profiles;
create policy "profiles are public"
  on public.profiles for select
  using (true);

drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Trust score, tier, role and human_approved are server-owned.
revoke update on public.profiles from authenticated;
grant update (display_name, handle, bio, avatar_url) on public.profiles to authenticated;

-- Reference data ------------------------------------------------------------
drop policy if exists "shops are public" on public.shops;
create policy "shops are public" on public.shops for select using (true);

drop policy if exists "brands are public" on public.brands;
create policy "brands are public" on public.brands for select using (true);

drop policy if exists "products are public" on public.products;
create policy "products are public" on public.products for select using (true);

-- Reviews -------------------------------------------------------------------
drop policy if exists "reviews are readable" on public.reviews;
create policy "reviews are readable"
  on public.reviews for select
  using (
    status = 'published'
    or user_id = auth.uid()
    or public.is_moderator(auth.uid())
  );

drop policy if exists "reviews insert own" on public.reviews;
create policy "reviews insert own"
  on public.reviews for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "reviews update own" on public.reviews;
create policy "reviews update own"
  on public.reviews for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "reviews delete own" on public.reviews;
create policy "reviews delete own"
  on public.reviews for delete
  to authenticated
  using (user_id = auth.uid());

-- Review media --------------------------------------------------------------
drop policy if exists "review media readable" on public.review_media;
create policy "review media readable"
  on public.review_media for select
  using (
    exists (
      select 1 from public.reviews r
      where r.id = review_id
        and (
          r.status = 'published'
          or r.user_id = auth.uid()
          or public.is_moderator(auth.uid())
        )
    )
  );

drop policy if exists "review media insert own" on public.review_media;
create policy "review media insert own"
  on public.review_media for insert
  to authenticated
  with check (
    exists (
      select 1 from public.reviews r
      where r.id = review_id and r.user_id = auth.uid()
    )
  );

drop policy if exists "review media delete own" on public.review_media;
create policy "review media delete own"
  on public.review_media for delete
  to authenticated
  using (
    exists (
      select 1 from public.reviews r
      where r.id = review_id and r.user_id = auth.uid()
    )
  );

-- Comments ------------------------------------------------------------------
drop policy if exists "comments readable" on public.comments;
create policy "comments readable"
  on public.comments for select
  using (
    status = 'published'
    or user_id = auth.uid()
    or public.is_moderator(auth.uid())
  );

drop policy if exists "comments insert own" on public.comments;
create policy "comments insert own"
  on public.comments for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "comments delete own" on public.comments;
create policy "comments delete own"
  on public.comments for delete
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "comments moderate" on public.comments;
create policy "comments moderate"
  on public.comments for update
  to authenticated
  using (public.is_moderator(auth.uid()))
  with check (public.is_moderator(auth.uid()));

-- Reactions -----------------------------------------------------------------
drop policy if exists "reactions readable" on public.reactions;
create policy "reactions readable" on public.reactions for select using (true);

drop policy if exists "reactions insert own" on public.reactions;
create policy "reactions insert own"
  on public.reactions for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "reactions update own" on public.reactions;
create policy "reactions update own"
  on public.reactions for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "reactions delete own" on public.reactions;
create policy "reactions delete own"
  on public.reactions for delete
  to authenticated
  using (user_id = auth.uid());

-- Codes ---------------------------------------------------------------------
drop policy if exists "codes readable" on public.codes;
create policy "codes readable" on public.codes for select using (true);

drop policy if exists "codes insert contributor" on public.codes;
create policy "codes insert contributor"
  on public.codes for insert
  to authenticated
  with check (
    owner_id = auth.uid()
    and sponsored = false
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.tier in ('contributor', 'trusted', 'verified')
    )
  );

drop policy if exists "codes delete own" on public.codes;
create policy "codes delete own"
  on public.codes for delete
  to authenticated
  using (owner_id = auth.uid());

-- Code votes ----------------------------------------------------------------
drop policy if exists "code votes readable" on public.code_votes;
create policy "code votes readable" on public.code_votes for select using (true);

drop policy if exists "code votes insert own" on public.code_votes;
create policy "code votes insert own"
  on public.code_votes for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "code votes update own" on public.code_votes;
create policy "code votes update own"
  on public.code_votes for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Trust & badges ------------------------------------------------------------
drop policy if exists "trust events own or moderator" on public.trust_events;
create policy "trust events own or moderator"
  on public.trust_events for select
  using (user_id = auth.uid() or public.is_moderator(auth.uid()));

drop policy if exists "badges own or moderator" on public.badges;
create policy "badges own or moderator"
  on public.badges for select
  using (user_id = auth.uid() or public.is_moderator(auth.uid()));

-- Reports -------------------------------------------------------------------
drop policy if exists "reports insert own" on public.reports;
create policy "reports insert own"
  on public.reports for insert
  to authenticated
  with check (reporter_id = auth.uid());

drop policy if exists "reports own or moderator" on public.reports;
create policy "reports own or moderator"
  on public.reports for select
  using (reporter_id = auth.uid() or public.is_moderator(auth.uid()));

-- Audit log -----------------------------------------------------------------
drop policy if exists "audit moderators only" on public.audit_events;
create policy "audit moderators only"
  on public.audit_events for select
  using (public.is_moderator(auth.uid()));

-- Revenue plumbing ----------------------------------------------------------
drop policy if exists "campaigns public" on public.campaigns;
create policy "campaigns public" on public.campaigns for select using (true);

drop policy if exists "ad placements public" on public.ad_placements;
create policy "ad placements public" on public.ad_placements for select using (true);
