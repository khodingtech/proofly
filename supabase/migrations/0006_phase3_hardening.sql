-- ---------------------------------------------------------------------------
-- 0006: Phase 3 hardening
--
-- Apply after 0001-0005. This migration is intentionally additive and does not
-- change the product architecture.
--
-- Fixes:
--   1. Direct appeal inserts were possible for ANY investigation because the
--      insert policy only checked user_id = auth.uid(). Appeals must go through
--      submit_appeal(), which verifies the investigation's subject.
--   2. The 'exceptional' tier was added in 0005 but the review auto-publish
--      trigger and the code-insert policy still stopped at 'verified'.
--   3. The +/-10 manual adjustment cap and the one-open-appeal rule could be
--      raced by concurrent requests. Both RPCs now take a per-target advisory
--      lock, and a partial unique index backs the appeal rule.
-- ---------------------------------------------------------------------------

-- 1. Appeals are RPC-only -----------------------------------------------------

drop policy if exists "appeals own insert" on public.appeals;
revoke insert, update, delete on public.appeals from authenticated;
revoke insert, update, delete on public.appeals from anon;

-- Only one open appeal per investigation, enforced even under concurrency.
create unique index if not exists appeals_one_open_idx
  on public.appeals (investigation_id)
  where status = 'open';

-- 2. Exceptional tier parity --------------------------------------------------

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
      when author_tier in ('trusted', 'verified', 'exceptional') then 'published'
      else 'pending'
    end;
  end if;

  return new;
end;
$$;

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
        and p.tier in ('contributor', 'trusted', 'verified', 'exceptional')
    )
  );

-- 3. Concurrency-safe score adjustments --------------------------------------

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

  -- Serialise concurrent adjustments for the same account so the rolling cap
  -- cannot be exceeded by two moderators acting at the same time.
  perform pg_advisory_xact_lock(hashtextextended('score_adjustment:' || p_user::text, 0));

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

-- 4. Concurrency-safe appeals -------------------------------------------------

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

  -- One open appeal per investigation, even if two tabs submit together.
  perform pg_advisory_xact_lock(hashtextextended('appeal:' || p_investigation_id::text, 0));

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

grant execute on function public.submit_appeal(uuid, text) to authenticated;
grant execute on function public.adjust_trust_score(uuid, integer, text) to authenticated;
