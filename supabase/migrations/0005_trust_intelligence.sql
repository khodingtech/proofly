-- Proofly Phase 2 — Trust Intelligence & Verification Engine
--
-- Adds evidence verification, anti-manipulation investigations, appeals,
-- explainable score history and moderator score adjustments. Apply after
-- 0001–0004. The TypeScript mirror is src/lib/trust.ts + src/lib/integrity.ts.

-- ---------------------------------------------------------------------------
-- Tiers
-- ---------------------------------------------------------------------------

alter table public.profiles drop constraint if exists profiles_tier_check;
alter table public.profiles
  add constraint profiles_tier_check
  check (tier in ('new', 'contributor', 'trusted', 'verified', 'exceptional'));

-- ---------------------------------------------------------------------------
-- Evidence records (private)
-- ---------------------------------------------------------------------------

create table if not exists public.evidence_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  review_id uuid not null references public.reviews(id) on delete cascade,
  category text not null check (category in (
    'receipt', 'order_confirmation', 'delivery_confirmation',
    'transaction_reference', 'product_photo', 'service_document', 'other'
  )),
  title text not null check (char_length(title) between 3 and 120),
  reference text not null default '',
  notes text not null default '',
  file_path text,
  status text not null default 'submitted' check (status in (
    'submitted', 'under_review', 'verified', 'rejected', 'needs_info'
  )),
  verification_source text not null default 'self_reported' check (verification_source in (
    'manual_moderator', 'provider_interface', 'self_reported', 'system_check'
  )),
  verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists evidence_records_user_idx
  on public.evidence_records (user_id, created_at desc);
create index if not exists evidence_records_review_idx
  on public.evidence_records (review_id);
create index if not exists evidence_records_status_idx
  on public.evidence_records (status, created_at desc);

create table if not exists public.evidence_audit (
  id uuid primary key default gen_random_uuid(),
  evidence_id uuid not null references public.evidence_records(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists evidence_audit_evidence_idx
  on public.evidence_audit (evidence_id, created_at);

-- ---------------------------------------------------------------------------
-- Investigations, signals and appeals
-- ---------------------------------------------------------------------------

create table if not exists public.investigations (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.profiles(id) on delete cascade,
  risk_level text not null default 'low' check (risk_level in ('low', 'medium', 'high', 'critical')),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  summary text not null default '',
  assigned_to uuid references public.profiles(id) on delete set null,
  outcome text,
  appeal_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists investigations_subject_idx
  on public.investigations (subject_id, created_at desc);
create index if not exists investigations_status_idx
  on public.investigations (status, risk_level, updated_at desc);
create unique index if not exists investigations_one_open_per_subject_idx
  on public.investigations (subject_id)
  where status in ('open', 'reviewing');

create table if not exists public.risk_signals (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  signal_key text not null,
  type text not null check (type in (
    'related_accounts', 'coordinated_voting', 'unusual_frequency',
    'duplicate_content', 'suspicious_interactions', 'repeated_promotion'
  )),
  label text not null,
  detail text not null default '',
  weight integer not null default 0 check (weight between 0 and 100),
  evidence_refs jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (investigation_id, signal_key)
);

create index if not exists risk_signals_investigation_idx
  on public.risk_signals (investigation_id);

create table if not exists public.investigation_notes (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  note text not null check (char_length(note) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists investigation_notes_investigation_idx
  on public.investigation_notes (investigation_id, created_at);

create table if not exists public.appeals (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  message text not null check (char_length(message) between 20 and 2000),
  status text not null default 'open' check (status in ('open', 'upheld', 'overturned', 'needs_info')),
  response text,
  moderator_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists appeals_status_idx on public.appeals (status, created_at desc);
create index if not exists appeals_user_idx on public.appeals (user_id, created_at desc);

alter table public.investigations
  drop constraint if exists investigations_appeal_fk;
alter table public.investigations
  add constraint investigations_appeal_fk
  foreign key (appeal_id) references public.appeals(id) on delete set null;

-- ---------------------------------------------------------------------------
-- Score history and manual adjustments
-- ---------------------------------------------------------------------------

create table if not exists public.score_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  score integer not null check (score between 0 and 100),
  tier text not null,
  status text not null check (status in ('provisional', 'established', 'insufficient_data')),
  reason text not null default '',
  kind text not null default 'calculated' check (kind in ('calculated', 'manual', 'event')),
  delta integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists score_snapshots_user_idx
  on public.score_snapshots (user_id, created_at desc);

create table if not exists public.score_adjustments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  moderator_id uuid not null references public.profiles(id) on delete restrict,
  points integer not null check (points between -10 and 10 and points <> 0),
  reason text not null check (char_length(reason) between 8 and 500),
  score_before integer not null,
  score_after integer not null,
  created_at timestamptz not null default now()
);

create index if not exists score_adjustments_user_idx
  on public.score_adjustments (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.evidence_records enable row level security;
alter table public.evidence_audit enable row level security;
alter table public.investigations enable row level security;
alter table public.risk_signals enable row level security;
alter table public.investigation_notes enable row level security;
alter table public.appeals enable row level security;
alter table public.score_snapshots enable row level security;
alter table public.score_adjustments enable row level security;

-- Evidence: owner + moderators only. Never public.
drop policy if exists "evidence owner or moderator read" on public.evidence_records;
create policy "evidence owner or moderator read"
  on public.evidence_records for select
  using (user_id = auth.uid() or public.is_moderator(auth.uid()));

drop policy if exists "evidence owner insert" on public.evidence_records;
create policy "evidence owner insert"
  on public.evidence_records for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.reviews r
      where r.id = review_id and r.user_id = auth.uid() and r.status <> 'removed'
    )
  );

drop policy if exists "evidence owner delete while submitted" on public.evidence_records;
create policy "evidence owner delete while submitted"
  on public.evidence_records for delete
  to authenticated
  using (user_id = auth.uid() and status = 'submitted');

drop policy if exists "evidence audit owner or moderator read" on public.evidence_audit;
create policy "evidence audit owner or moderator read"
  on public.evidence_audit for select
  using (
    public.is_moderator(auth.uid())
    or exists (
      select 1 from public.evidence_records e
      where e.id = evidence_id and e.user_id = auth.uid()
    )
  );

drop policy if exists "evidence audit owner submit" on public.evidence_audit;
create policy "evidence audit owner submit"
  on public.evidence_audit for insert
  to authenticated
  with check (
    actor_id = auth.uid()
    and action = 'evidence.submitted'
    and exists (
      select 1 from public.evidence_records e
      where e.id = evidence_id and e.user_id = auth.uid()
    )
  );

drop policy if exists "evidence audit moderator insert" on public.evidence_audit;
create policy "evidence audit moderator insert"
  on public.evidence_audit for insert
  to authenticated
  with check (public.is_moderator(auth.uid()));

-- Investigations: subject can read their own; only moderators write.
drop policy if exists "investigations subject or moderator read" on public.investigations;
create policy "investigations subject or moderator read"
  on public.investigations for select
  using (subject_id = auth.uid() or public.is_moderator(auth.uid()));

drop policy if exists "risk signals subject or moderator read" on public.risk_signals;
create policy "risk signals subject or moderator read"
  on public.risk_signals for select
  using (
    public.is_moderator(auth.uid())
    or exists (
      select 1 from public.investigations i
      where i.id = investigation_id and i.subject_id = auth.uid()
    )
  );

drop policy if exists "investigation notes subject or moderator read" on public.investigation_notes;
create policy "investigation notes subject or moderator read"
  on public.investigation_notes for select
  using (
    public.is_moderator(auth.uid())
    or exists (
      select 1 from public.investigations i
      where i.id = investigation_id and i.subject_id = auth.uid()
    )
  );

drop policy if exists "appeals own or moderator read" on public.appeals;
create policy "appeals own or moderator read"
  on public.appeals for select
  using (user_id = auth.uid() or public.is_moderator(auth.uid()));

drop policy if exists "appeals own insert" on public.appeals;
create policy "appeals own insert"
  on public.appeals for insert
  to authenticated
  with check (user_id = auth.uid() and status = 'open');

drop policy if exists "score snapshots own or moderator read" on public.score_snapshots;
create policy "score snapshots own or moderator read"
  on public.score_snapshots for select
  using (user_id = auth.uid() or public.is_moderator(auth.uid()));

drop policy if exists "score adjustments own or moderator read" on public.score_adjustments;
create policy "score adjustments own or moderator read"
  on public.score_adjustments for select
  using (user_id = auth.uid() or public.is_moderator(auth.uid()));

-- Column grants: clients cannot forge verification status or write scores.
revoke insert, update on public.evidence_records from authenticated;
grant insert (user_id, review_id, category, title, reference, notes, file_path, status, verification_source)
  on public.evidence_records to authenticated;
revoke update on public.profiles from authenticated;
grant update (display_name, handle, bio, avatar_url) on public.profiles to authenticated;
revoke insert, update, delete on public.score_adjustments from authenticated;
revoke insert, update, delete on public.score_snapshots from authenticated;
revoke insert, update, delete on public.investigations from authenticated;
revoke insert, update, delete on public.risk_signals from authenticated;
revoke insert, update, delete on public.investigation_notes from authenticated;

-- Evidence status is server-owned.
create or replace function public.protect_evidence_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Service-role and trigger writes have no JWT; only signed-in non-moderators
  -- are forced back to the safe, self-reported shape.
  if auth.uid() is not null and not public.is_moderator(auth.uid()) then
    new.user_id := auth.uid();
    new.status := 'submitted';
    new.verification_source := 'self_reported';
    new.verified_by := null;
    new.verified_at := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists evidence_records_protect on public.evidence_records;
create trigger evidence_records_protect
before insert or update on public.evidence_records
for each row execute function public.protect_evidence_fields();

-- ---------------------------------------------------------------------------
-- Trust Intelligence score (v2). Mirrors src/lib/trust.ts.
-- ---------------------------------------------------------------------------

create or replace function public.recalculate_trust_score(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_review_count integer := 0;
  v_evidence_count integer := 0;
  v_verified_evidence integer := 0;
  v_pending_evidence integer := 0;
  v_rejected_evidence integer := 0;
  v_evidence_quality numeric := 0;
  v_category_count integer := 0;
  v_evidence_coverage numeric := 0;
  v_self_reported integer := 0;
  v_link_count integer := 0;
  v_disclosed_count integer := 0;
  v_helpful integer := 0;
  v_suspicious integer := 0;
  v_unique_voters integer := 0;
  v_distinct_ratings integer := 0;
  v_violations integer := 0;
  v_age_days integer := 0;
  v_human boolean := false;
  v_profile_complete numeric := 0;
  v_depth numeric := 0;
  v_cadence numeric := 0.5;
  v_span_days numeric := 0;
  v_identity numeric := 0;
  v_evidence numeric := 0;
  v_reliability numeric := 0;
  v_community numeric := 0;
  v_compliance numeric := 0;
  v_helpful_share numeric := 0.5;
  v_consistency numeric := 0.5;
  v_disclosure numeric := 1;
  v_acceptance numeric := 0.75;
  v_clean numeric := 1;
  v_raw numeric := 0;
  v_confidence numeric := 0;
  v_prior numeric := 0;
  v_manual integer := 0;
  v_total integer := 0;
  v_tier text := 'new';
  v_status text := 'insufficient_data';
  v_previous integer := 0;
begin
  if p_user is null or not exists (select 1 from public.profiles where id = p_user) then
    return;
  end if;

  -- A signed-in user may refresh their own score; moderators may refresh anyone.
  -- Trigger and scheduled calls run without a JWT and are allowed through.
  if auth.uid() is not null
     and auth.uid() <> p_user
     and not public.is_moderator(auth.uid()) then
    raise exception 'Not authorised';
  end if;

  select
    count(*),
    count(*) filter (
      where exists (select 1 from public.review_media m where m.review_id = r.id)
         or coalesce(btrim(r.duration_used), '') <> ''
    ),
    count(*) filter (where coalesce(btrim(r.product_url), '') <> ''),
    count(*) filter (where coalesce(btrim(r.product_url), '') <> '' and r.disclosure),
    count(distinct r.rating),
    coalesce(avg(
      least(char_length(r.body)::numeric / 600, 1) * 0.6
      + (
        (case when coalesce(btrim(r.duration_used), '') <> '' then 1 else 0 end)
        + (case when coalesce(btrim(r.price_paid), '') <> '' then 1 else 0 end)
        + (case when r.delivery_days is not null then 1 else 0 end)
        + (case when coalesce(btrim(r.delivery_condition), '') <> '' then 1 else 0 end)
        + (case when coalesce(btrim(r.product_url), '') <> '' then 1 else 0 end)
      )::numeric / 5 * 0.4
    ), 0)
  into v_review_count, v_self_reported, v_link_count, v_disclosed_count,
       v_distinct_ratings, v_depth
  from public.reviews r
  where r.user_id = p_user and r.status <> 'removed';

  select
    count(*),
    count(*) filter (where status = 'verified'),
    count(*) filter (where status in ('submitted', 'under_review')),
    count(*) filter (where status = 'rejected'),
    count(distinct category),
    coalesce(avg(case status
      when 'verified' then 1
      when 'under_review' then 0.5
      when 'submitted' then 0.35
      when 'needs_info' then 0.3
      else 0 end), 0)
  into v_evidence_count, v_verified_evidence, v_pending_evidence,
       v_rejected_evidence, v_category_count, v_evidence_quality
  from public.evidence_records
  where user_id = p_user
    and review_id in (
      select id from public.reviews
      where user_id = p_user and status <> 'removed'
    );

  if v_review_count = 0 then
    v_evidence_coverage := 0;
  else
    v_evidence_coverage := greatest(v_self_reported, (
      select count(distinct review_id) from public.evidence_records
      where user_id = p_user
        and review_id in (
          select id from public.reviews
          where user_id = p_user and status <> 'removed'
        )
    ))::numeric / v_review_count;
  end if;

  if v_evidence_count = 0 then
    v_evidence_quality := case when v_self_reported > 0 then 0.35 else 0 end;
  end if;

  select
    count(*) filter (where x.type = 'helpful'),
    count(*) filter (where x.type = 'suspicious'),
    count(distinct x.user_id)
  into v_helpful, v_suspicious, v_unique_voters
  from public.reactions x
  join public.reviews r on r.id = x.review_id
  where r.user_id = p_user and r.status <> 'removed';

  select count(*) into v_violations
  from public.trust_events
  where user_id = p_user and type = 'violation'
    and created_at > now() - interval '180 days';

  select
    greatest(0, floor(extract(epoch from (now() - joined_at)) / 86400)::integer),
    human_approved,
    (
      (case when coalesce(btrim(handle), '') <> '' then 1 else 0 end)
      + (case when coalesce(btrim(bio), '') <> '' and char_length(bio) >= 20 then 1 else 0 end)
      + (case when avatar_url is not null then 1 else 0 end)
    )::numeric / 3
  into v_age_days, v_human, v_profile_complete
  from public.profiles where id = p_user;

  v_identity := 100 * (0.45 * least(v_age_days::numeric / 90, 1)
    + 0.35 * (case when v_human then 1 else 0.35 end)
    + 0.20 * v_profile_complete);

  v_evidence := 100 * (
    0.45 * v_evidence_coverage
    + 0.35 * v_evidence_quality
    + 0.20 * least(v_category_count::numeric / 4, 1)
  );

  if v_review_count >= 3 then
    v_consistency := case
      when v_distinct_ratings <= 1 then 0.25
      when v_distinct_ratings = 2 then 0.6
      when v_distinct_ratings = 3 then 0.8
      else 1 end;
  elsif v_review_count > 0 then
    v_consistency := case when v_distinct_ratings >= 2 then 0.6 else 0.4 end;
  end if;

  if v_review_count >= 2 then
    select extract(epoch from (max(created_at) - min(created_at))) / 86400
      into v_span_days
    from public.reviews
    where user_id = p_user and status <> 'removed';
    v_cadence := least(v_span_days / greatest(v_review_count - 1, 1) / 7, 1);
  end if;

  v_reliability := 100 * (0.45 * v_depth + 0.35 * v_consistency + 0.20 * v_cadence);

  v_helpful_share := (v_helpful + 5)::numeric / (v_helpful + v_suspicious + 10);
  v_community := 100 * (
    0.65 * v_helpful_share
    + 0.20 * least(v_unique_voters::numeric / 10, 1)
    + 0.15
  );

  if v_link_count = 0 then
    v_disclosure := 1;
  else
    v_disclosure := v_disclosed_count::numeric / v_link_count;
  end if;

  if v_evidence_count = 0 then
    v_acceptance := 0.75;
  else
    v_acceptance := (v_evidence_count - v_rejected_evidence)::numeric / v_evidence_count;
  end if;

  v_clean := greatest(0, 1 - v_violations * 0.25);
  v_compliance := 100 * (0.50 * v_disclosure + 0.30 * v_acceptance + 0.20 * v_clean);

  v_raw := 0.20 * v_identity + 0.25 * v_evidence + 0.20 * v_reliability
    + 0.20 * v_community + 0.15 * v_compliance;

  v_confidence :=
    0.35 * least(v_review_count::numeric / 8, 1)
    + 0.25 * least(v_evidence_count::numeric / 4, 1)
    + 0.15 * least((v_helpful + v_suspicious)::numeric / 15, 1)
    + 0.15 * least(v_age_days::numeric / 60, 1)
    + 0.10 * v_profile_complete;

  if v_review_count = 0 and v_evidence_count = 0 and (v_helpful + v_suspicious) = 0 then
    v_status := 'insufficient_data';
  elsif v_confidence < 0.45 or v_review_count < 3 then
    v_status := 'provisional';
  else
    v_status := 'established';
  end if;

  v_prior := greatest(0, 1 - v_confidence) * 0.6;
  v_raw := v_raw * (1 - v_prior) + 50 * v_prior;

  select coalesce(sum(points), 0) into v_manual
  from public.score_adjustments where user_id = p_user;
  v_manual := greatest(-10, least(10, v_manual));

  v_total := greatest(0, least(100, round(v_raw + v_manual)::integer));

  if v_total >= 90 and v_review_count >= 20 and v_age_days >= 180
     and v_verified_evidence >= 8 and v_violations = 0 and v_human then
    v_tier := 'exceptional';
  elsif v_total >= 75 and v_review_count >= 10 and v_age_days >= 60
     and v_verified_evidence >= 3 and v_human then
    v_tier := 'verified';
  elsif v_total >= 55 and v_review_count >= 6 and v_age_days >= 30
     and v_verified_evidence >= 1 then
    v_tier := 'trusted';
  elsif v_total >= 30 and v_review_count >= 3 and v_age_days >= 7 then
    v_tier := 'contributor';
  else
    v_tier := 'new';
  end if;

  select trust_score into v_previous from public.profiles where id = p_user;

  update public.profiles
  set trust_score = v_total, tier = v_tier
  where id = p_user;

  if v_previous is distinct from v_total then
    insert into public.score_snapshots
      (user_id, score, tier, status, reason, kind, delta)
    values (
      p_user, v_total, v_tier, v_status,
      'Recalculated from reviews, evidence and community signals',
      'calculated', v_total - coalesce(v_previous, 0)
    );
  end if;
end;
$$;

grant execute on function public.recalculate_trust_score(uuid) to authenticated;

-- Recalculate when evidence or manual adjustments change.
create or replace function public.recalc_from_evidence()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.recalculate_trust_score(coalesce(new.user_id, old.user_id));
  return coalesce(new, old);
end;
$$;

drop trigger if exists evidence_recalc_trust on public.evidence_records;
create trigger evidence_recalc_trust
after insert or update or delete on public.evidence_records
for each row execute function public.recalc_from_evidence();

create or replace function public.recalc_from_adjustment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.recalculate_trust_score(coalesce(new.user_id, old.user_id));
  return coalesce(new, old);
end;
$$;

drop trigger if exists score_adjustments_recalc on public.score_adjustments;
create trigger score_adjustments_recalc
after insert or update or delete on public.score_adjustments
for each row execute function public.recalc_from_adjustment();

-- ---------------------------------------------------------------------------
-- Moderator RPCs
-- ---------------------------------------------------------------------------

create or replace function public.review_evidence(
  p_evidence_id uuid,
  p_action text,
  p_note text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_evidence public.evidence_records%rowtype;
  v_status text;
begin
  if not public.is_moderator(auth.uid()) then
    raise exception 'Not authorised';
  end if;
  if p_action not in ('verify', 'reject', 'needs_info', 'under_review') then
    raise exception 'Invalid evidence action';
  end if;

  select * into v_evidence from public.evidence_records where id = p_evidence_id;
  if not found then
    raise exception 'Evidence not found';
  end if;

  v_status := case p_action
    when 'verify' then 'verified'
    when 'reject' then 'rejected'
    when 'needs_info' then 'needs_info'
    else 'under_review' end;

  update public.evidence_records
  set status = v_status,
      verification_source = case
        when p_action = 'under_review' then verification_source
        else 'manual_moderator' end,
      verified_by = case when p_action = 'verify' then auth.uid() else null end,
      verified_at = case when p_action = 'verify' then now() else null end,
      updated_at = now()
  where id = p_evidence_id;

  insert into public.evidence_audit (evidence_id, actor_id, action, note)
  values (p_evidence_id, auth.uid(), 'evidence.' || p_action, coalesce(p_note, ''));

  insert into public.audit_events (actor_id, action, target_type, target_id, note)
  values (auth.uid(), 'evidence.' || p_action, 'evidence', p_evidence_id, coalesce(p_note, ''));

  perform public.recalculate_trust_score(v_evidence.user_id);
end;
$$;

create or replace function public.update_investigation(
  p_investigation_id uuid,
  p_status text,
  p_note text default '',
  p_outcome text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_subject uuid;
begin
  if not public.is_moderator(auth.uid()) then
    raise exception 'Not authorised';
  end if;
  if p_status not in ('open', 'reviewing', 'resolved', 'dismissed') then
    raise exception 'Invalid investigation status';
  end if;

  update public.investigations
  set status = p_status,
      assigned_to = auth.uid(),
      outcome = coalesce(p_outcome, outcome),
      updated_at = now()
  where id = p_investigation_id
  returning subject_id into v_subject;

  if v_subject is null then
    raise exception 'Investigation not found';
  end if;

  if coalesce(btrim(p_note), '') <> '' then
    insert into public.investigation_notes (investigation_id, actor_id, note)
    values (p_investigation_id, auth.uid(), left(p_note, 1000));
  end if;

  insert into public.audit_events (actor_id, action, target_type, target_id, note)
  values (auth.uid(), 'investigation.' || p_status, 'investigation', p_investigation_id, coalesce(p_note, ''));
end;
$$;

create or replace function public.submit_appeal(
  p_investigation_id uuid,
  p_message text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_appeal uuid;
  v_subject uuid;
begin
  select subject_id into v_subject from public.investigations where id = p_investigation_id;
  if v_subject is null then
    raise exception 'Investigation not found';
  end if;
  if v_subject <> auth.uid() then
    raise exception 'Not authorised';
  end if;
  if exists (
    select 1 from public.investigations
    where id = p_investigation_id and status in ('resolved', 'dismissed')
  ) then
    raise exception 'This investigation is already closed';
  end if;
  if char_length(coalesce(btrim(p_message), '')) < 20 then
    raise exception 'Explain the appeal in at least 20 characters';
  end if;
  if exists (
    select 1 from public.appeals
    where investigation_id = p_investigation_id and status = 'open'
  ) then
    raise exception 'An appeal is already open for this investigation';
  end if;

  insert into public.appeals (investigation_id, user_id, message)
  values (p_investigation_id, auth.uid(), left(p_message, 2000))
  returning id into v_appeal;

  update public.investigations
  set appeal_id = v_appeal, updated_at = now()
  where id = p_investigation_id;

  insert into public.audit_events (actor_id, action, target_type, target_id, note)
  values (auth.uid(), 'appeal.received', 'appeal', v_appeal, 'Reviewer submitted an appeal.');

  return v_appeal;
end;
$$;

create or replace function public.resolve_appeal(
  p_appeal_id uuid,
  p_status text,
  p_response text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_appeal public.appeals%rowtype;
begin
  if not public.is_moderator(auth.uid()) then
    raise exception 'Not authorised';
  end if;
  if p_status not in ('upheld', 'overturned', 'needs_info') then
    raise exception 'Invalid appeal status';
  end if;

  select * into v_appeal from public.appeals where id = p_appeal_id;
  if not found then
    raise exception 'Appeal not found';
  end if;
  if v_appeal.status <> 'open' then
    raise exception 'This appeal has already been resolved';
  end if;

  update public.appeals
  set status = p_status,
      response = left(coalesce(p_response, ''), 2000),
      moderator_id = auth.uid(),
      resolved_at = now()
  where id = p_appeal_id;

  update public.investigations
  set status = case
        when p_status = 'overturned' then 'dismissed'
        when p_status = 'upheld' then 'resolved'
        else status end,
      outcome = case
        when p_status = 'overturned' then 'Appeal overturned the investigation'
        when p_status = 'upheld' then 'Appeal reviewed; investigation upheld'
        else outcome end,
      updated_at = now()
  where id = v_appeal.investigation_id;

  insert into public.investigation_notes (investigation_id, actor_id, note)
  values (v_appeal.investigation_id, auth.uid(), 'Appeal ' || p_status || '. ' || left(coalesce(p_response, ''), 900));

  insert into public.audit_events (actor_id, action, target_type, target_id, note)
  values (auth.uid(), 'appeal.' || p_status, 'appeal', p_appeal_id, coalesce(p_response, ''));
end;
$$;

create or replace function public.adjust_trust_score(
  p_user uuid,
  p_points integer,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing integer := 0;
  v_before integer := 0;
  v_after integer := 0;
  v_adjustment uuid;
begin
  if not public.is_moderator(auth.uid()) then
    raise exception 'Not authorised';
  end if;
  if p_points is null or p_points = 0 or abs(p_points) > 10 then
    raise exception 'A single adjustment must be between -10 and +10';
  end if;
  if char_length(coalesce(btrim(p_reason), '')) < 8 then
    raise exception 'A clear reason is required';
  end if;

  select coalesce(sum(points), 0) into v_existing
  from public.score_adjustments where user_id = p_user;

  if v_existing + p_points > 10 or v_existing + p_points < -10 then
    raise exception 'Total manual adjustments are capped at +/-10';
  end if;

  select trust_score into v_before from public.profiles where id = p_user;
  if v_before is null then
    raise exception 'Account not found';
  end if;

  insert into public.score_adjustments
    (user_id, moderator_id, points, reason, score_before, score_after)
  values (p_user, auth.uid(), p_points, left(p_reason, 500), v_before, v_before)
  returning id into v_adjustment;

  perform public.recalculate_trust_score(p_user);
  select trust_score into v_after from public.profiles where id = p_user;

  update public.score_adjustments
  set score_after = v_after
  where id = v_adjustment;

  insert into public.audit_events (actor_id, action, target_type, target_id, note)
  values (
    auth.uid(), 'score.adjusted', 'user', p_user,
    (case when p_points > 0 then '+' else '' end) || p_points || ' manual adjustment. Reason: ' || left(p_reason, 400)
  );
end;
$$;

grant execute on function public.review_evidence(uuid, text, text) to authenticated;
grant execute on function public.update_investigation(uuid, text, text, text) to authenticated;
grant execute on function public.submit_appeal(uuid, text) to authenticated;
grant execute on function public.resolve_appeal(uuid, text, text) to authenticated;
grant execute on function public.adjust_trust_score(uuid, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Anti-manipulation scan (server-side, moderator-triggered or scheduled)
-- Signals create investigations. They never change a score or remove content.
-- ---------------------------------------------------------------------------

create or replace function public.record_risk_signal(
  p_user uuid,
  p_signal_key text,
  p_type text,
  p_label text,
  p_detail text,
  p_weight integer,
  p_refs jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_investigation uuid;
  v_total integer := 0;
  v_level text := 'low';
begin
  select id into v_investigation
  from public.investigations
  where subject_id = p_user and status in ('open', 'reviewing')
  limit 1;

  if v_investigation is null then
    insert into public.investigations (subject_id, risk_level, status, summary)
    values (p_user, 'low', 'open', p_detail)
    returning id into v_investigation;

    insert into public.audit_events (actor_id, action, target_type, target_id, note)
    values (auth.uid(), 'investigation.opened', 'investigation', v_investigation, p_detail);
  end if;

  insert into public.risk_signals
    (investigation_id, signal_key, type, label, detail, weight, evidence_refs)
  values (v_investigation, p_signal_key, p_type, p_label, p_detail, p_weight, coalesce(p_refs, '[]'::jsonb))
  on conflict (investigation_id, signal_key) do nothing;

  select coalesce(sum(weight), 0) into v_total
  from public.risk_signals where investigation_id = v_investigation;

  v_level := case
    when v_total >= 75 then 'critical'
    when v_total >= 50 then 'high'
    when v_total >= 25 then 'medium'
    else 'low' end;

  update public.investigations
  set risk_level = v_level, summary = p_detail, updated_at = now()
  where id = v_investigation;
end;
$$;

-- Internal helper only. run_manipulation_scan (security definer) calls it.
revoke all on function public.record_risk_signal(uuid, text, text, text, text, integer, jsonb)
  from public, anon, authenticated;

create or replace function public.run_manipulation_scan()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
  r record;
begin
  if not public.is_moderator(auth.uid()) then
    raise exception 'Not authorised';
  end if;

  -- Unusual frequency: 4+ reviews in any rolling 24 hours.
  for r in
    select burst.user_id,
      max(burst.n) as n,
      jsonb_agg(distinct burst.id) as refs
    from (
      select a.user_id, a.id, count(*) as n
      from public.reviews a
      join public.reviews b
        on b.user_id = a.user_id
       and b.status <> 'removed'
       and b.created_at between a.created_at and a.created_at + interval '24 hours'
      where a.status <> 'removed'
        and a.created_at > now() - interval '30 days'
      group by a.user_id, a.id
      having count(*) >= 4
    ) burst
    group by burst.user_id
  loop
    perform public.record_risk_signal(
      r.user_id,
      'frequency-' || r.user_id,
      'unusual_frequency',
      'Unusual frequency',
      r.n || ' reviews were posted within 24 hours.',
      30,
      r.refs
    );
    v_count := v_count + 1;
  end loop;

  -- Duplicate content: identical normalised review text across accounts.
  for r in
    select a.user_id, a.id as left_id, b.id as right_id
    from public.reviews a
    join public.reviews b
      on a.id < b.id
     and a.user_id <> b.user_id
     and a.status <> 'removed' and b.status <> 'removed'
     and lower(regexp_replace(a.body, '\s+', ' ', 'g'))
       = lower(regexp_replace(b.body, '\s+', ' ', 'g'))
  loop
    perform public.record_risk_signal(
      r.user_id,
      'duplicate-' || r.left_id || '-' || r.right_id,
      'duplicate_content',
      'Duplicate content',
      'Review text matches another account word for word.',
      30,
      jsonb_build_array(r.left_id, r.right_id)
    );
    v_count := v_count + 1;
  end loop;

  -- Coordinated voting: 3+ reactions on one review inside an hour.
  for r in
    select x.user_id, x.review_id
    from public.reactions x
    join public.reactions y
      on y.review_id = x.review_id
     and y.created_at between x.created_at and x.created_at + interval '1 hour'
    group by x.user_id, x.review_id
    having count(distinct y.user_id) >= 3
  loop
    perform public.record_risk_signal(
      r.user_id,
      'coordinated-' || r.review_id || '-' || r.user_id,
      'coordinated_voting',
      'Coordinated voting',
      'Several reactions landed on one review inside an hour.',
      20,
      jsonb_build_array(r.review_id)
    );
    v_count := v_count + 1;
  end loop;

  -- Related accounts: joined within three days and reviewed the same product.
  for r in
    select a.id as left_user, b.id as right_user,
      jsonb_agg(distinct ra.id) as refs
    from public.profiles a
    join public.profiles b
      on a.id < b.id
     and abs(extract(epoch from (a.joined_at - b.joined_at))) <= 3 * 86400
    join public.reviews ra
      on ra.user_id = a.id and ra.status <> 'removed'
    join public.reviews rb
      on rb.user_id = b.id and rb.status <> 'removed'
     and rb.product_id = ra.product_id
    group by a.id, b.id
  loop
    perform public.record_risk_signal(
      r.left_user,
      'related-' || r.left_user || '-' || r.right_user,
      'related_accounts',
      'Related accounts',
      'Two accounts joined within three days and reviewed the same product.',
      25,
      r.refs
    );
    perform public.record_risk_signal(
      r.right_user,
      'related-' || r.left_user || '-' || r.right_user,
      'related_accounts',
      'Related accounts',
      'Two accounts joined within three days and reviewed the same product.',
      25,
      r.refs
    );
    v_count := v_count + 2;
  end loop;

  -- Suspicious interactions: repeated reciprocal reactions between two accounts.
  for r in
    select p.actor, p.target,
      count(*) + (
        select count(*)
        from public.reactions rb
        join public.reviews r2 on r2.id = rb.review_id
        where rb.user_id = p.target
          and r2.user_id = p.actor
          and r2.status <> 'removed'
      ) as n
    from (
      select ra.user_id as actor, rv.user_id as target
      from public.reactions ra
      join public.reviews rv on rv.id = ra.review_id
      where rv.status <> 'removed' and ra.user_id <> rv.user_id
    ) p
    where exists (
      select 1
      from public.reactions rb
      join public.reviews r2 on r2.id = rb.review_id
      where rb.user_id = p.target
        and r2.user_id = p.actor
        and r2.status <> 'removed'
    )
    group by p.actor, p.target
    having count(*) + (
      select count(*)
      from public.reactions rb
      join public.reviews r2 on r2.id = rb.review_id
      where rb.user_id = p.target
        and r2.user_id = p.actor
        and r2.status <> 'removed'
    ) >= 4
  loop
    perform public.record_risk_signal(
      r.actor,
      'interaction-' || md5(least(r.actor::text, r.target::text) || greatest(r.actor::text, r.target::text)),
      'suspicious_interactions',
      'Suspicious interactions',
      'Repeated reciprocal reactions with another account (' || r.n || ' interactions).',
      20,
      jsonb_build_array('pair:' || least(r.actor::text, r.target::text) || ':' || greatest(r.actor::text, r.target::text))
    );
    v_count := v_count + 1;
  end loop;

  -- Repeated promotion: same link domain in 3+ reviews.
  for r in
    select user_id, count(*) as n,
      jsonb_agg(id) as refs
    from public.reviews
    where status <> 'removed' and coalesce(btrim(product_url), '') <> ''
    group by user_id, lower(split_part(split_part(product_url, '//', 2), '/', 1))
    having count(*) >= 3
  loop
    perform public.record_risk_signal(
      r.user_id,
      'promotion-' || r.user_id || '-' || md5(r.refs::text),
      'repeated_promotion',
      'Repeated promotion',
      'The same shop link appears in ' || r.n || ' reviews.',
      15,
      r.refs
    );
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

grant execute on function public.run_manipulation_scan() to authenticated;

-- ---------------------------------------------------------------------------
-- Private evidence storage
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'evidence-private',
  'evidence-private',
  false,
  20971520,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

drop policy if exists "evidence private owner read" on storage.objects;
create policy "evidence private owner read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'evidence-private'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "evidence private moderator read" on storage.objects;
create policy "evidence private moderator read"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'evidence-private' and public.is_moderator(auth.uid()));

drop policy if exists "evidence private owner insert" on storage.objects;
create policy "evidence private owner insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'evidence-private'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "evidence private owner delete" on storage.objects;
create policy "evidence private owner delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'evidence-private'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
