-- Trust Score v1 — keep in sync with src/lib/trust.ts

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

create or replace function public.recalculate_trust_score(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_review_count integer := 0;
  v_evidence_count integer := 0;
  v_link_count integer := 0;
  v_disclosed_count integer := 0;
  v_helpful integer := 0;
  v_suspicious integer := 0;
  v_distinct_ratings integer := 0;
  v_violations integer := 0;
  v_age_days integer := 0;
  v_human_approved boolean := false;
  v_h numeric := 0;
  v_e numeric := 0;
  v_v numeric := 0;
  v_a numeric := 0;
  v_c numeric := 0.5;
  v_d numeric := 1;
  v_penalty numeric := 0;
  v_score integer := 0;
  v_tier text := 'new';
begin
  if p_user is null then
    return;
  end if;

  if not exists (select 1 from public.profiles where id = p_user) then
    return;
  end if;

  select
    count(*),
    count(*) filter (
      where exists (select 1 from public.review_media m where m.review_id = r.id)
         or coalesce(btrim(r.duration_used), '') <> ''
    ),
    count(*) filter (where coalesce(btrim(r.product_url), '') <> ''),
    count(*) filter (where coalesce(btrim(r.product_url), '') <> '' and r.disclosure),
    count(distinct r.rating)
  into v_review_count, v_evidence_count, v_link_count, v_disclosed_count, v_distinct_ratings
  from public.reviews r
  where r.user_id = p_user and r.status <> 'removed';

  select
    count(*) filter (where x.type = 'helpful'),
    count(*) filter (where x.type = 'suspicious')
  into v_helpful, v_suspicious
  from public.reactions x
  join public.reviews r on r.id = x.review_id
  where r.user_id = p_user and r.status <> 'removed';

  select count(*) into v_violations
  from public.trust_events
  where user_id = p_user
    and type = 'violation'
    and created_at > now() - interval '180 days';

  select
    greatest(0, floor(extract(epoch from (now() - joined_at)) / 86400)::integer),
    human_approved
  into v_age_days, v_human_approved
  from public.profiles
  where id = p_user;

  v_h := v_helpful::numeric / (v_helpful + v_suspicious + 10);
  v_e := case when v_review_count = 0 then 0 else v_evidence_count::numeric / v_review_count end;
  v_v := least(v_review_count::numeric / 10, 1);
  v_a := least(v_age_days::numeric / 90, 1);

  if v_review_count >= 3 then
    v_c := case
      when v_distinct_ratings <= 1 then 0.25
      when v_distinct_ratings = 2 then 0.6
      when v_distinct_ratings = 3 then 0.8
      else 1
    end;
  elsif v_review_count > 0 then
    v_c := case when v_distinct_ratings >= 2 then 0.6 else 0.4 end;
  else
    v_c := 0.5;
  end if;

  if v_link_count = 0 then
    v_d := 1;
  else
    v_d := v_disclosed_count::numeric / v_link_count;
  end if;

  v_penalty :=
    (v_violations * 15)
    + case
        when (v_helpful + v_suspicious) >= 3
          and (v_suspicious::numeric / (v_helpful + v_suspicious)) > 0.3
        then 10
        else 0
      end;

  v_score := greatest(0, least(100, round(
    100 * (
      (0.30 * v_h) + (0.20 * v_e) + (0.20 * v_v)
      + (0.10 * v_a) + (0.10 * v_c) + (0.10 * v_d)
    ) - v_penalty
  )::integer));

  if v_human_approved and v_score >= 80 and v_review_count >= 10 and v_age_days >= 30 then
    v_tier := 'verified';
  elsif v_score >= 50 and v_review_count >= 5 and v_age_days >= 30 then
    v_tier := 'trusted';
  elsif v_score >= 20 and v_review_count >= 3 then
    v_tier := 'contributor';
  else
    v_tier := 'new';
  end if;

  update public.profiles
  set trust_score = v_score,
      tier = v_tier
  where id = p_user;
end;
$$;

grant execute on function public.recalculate_trust_score(uuid) to authenticated;
grant execute on function public.is_moderator(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Keep the score current
-- ---------------------------------------------------------------------------

create or replace function public.recalc_from_review()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target uuid;
begin
  target := coalesce(new.user_id, old.user_id);
  perform public.recalculate_trust_score(target);
  return coalesce(new, old);
end;
$$;

drop trigger if exists reviews_recalc_trust on public.reviews;
create trigger reviews_recalc_trust
after insert or update or delete on public.reviews
for each row execute function public.recalc_from_review();

create or replace function public.recalc_from_reaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target uuid;
begin
  select user_id into target
  from public.reviews
  where id = coalesce(new.review_id, old.review_id);

  perform public.recalculate_trust_score(target);
  return coalesce(new, old);
end;
$$;

drop trigger if exists reactions_recalc_trust on public.reactions;
create trigger reactions_recalc_trust
after insert or update or delete on public.reactions
for each row execute function public.recalc_from_reaction();

create or replace function public.recalc_from_trust_event()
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

drop trigger if exists trust_events_recalc on public.trust_events;
create trigger trust_events_recalc
after insert or update or delete on public.trust_events
for each row execute function public.recalc_from_trust_event();

create or replace function public.recalc_from_approval()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.recalculate_trust_score(new.id);
  return new;
end;
$$;

drop trigger if exists profiles_recalc_approval on public.profiles;
create trigger profiles_recalc_approval
after update of human_approved on public.profiles
for each row execute function public.recalc_from_approval();
