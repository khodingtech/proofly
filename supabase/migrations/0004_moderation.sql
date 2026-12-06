-- Moderation RPCs. Status changes and report resolutions are never direct
-- table writes from the browser.

create or replace function public.moderate_review(
  p_review_id uuid,
  p_action text,
  p_note text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_author uuid;
  v_action text;
begin
  if not public.is_moderator(auth.uid()) then
    raise exception 'Not authorised';
  end if;

  if p_action not in ('publish', 'remove') then
    raise exception 'Invalid moderation action';
  end if;

  update public.reviews
  set status = case when p_action = 'publish' then 'published' else 'removed' end
  where id = p_review_id
  returning user_id into v_author;

  if v_author is null then
    raise exception 'Review not found';
  end if;

  v_action := case when p_action = 'publish' then 'review.approved' else 'review.removed' end;

  insert into public.audit_events (actor_id, action, target_type, target_id, note)
  values (auth.uid(), v_action, 'review', p_review_id, coalesce(p_note, ''));

  perform public.recalculate_trust_score(v_author);
end;
$$;

create or replace function public.resolve_report(
  p_report_id uuid,
  p_status text,
  p_note text default '',
  p_remove_target boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.reports%rowtype;
begin
  if not public.is_moderator(auth.uid()) then
    raise exception 'Not authorised';
  end if;

  if p_status not in ('resolved', 'dismissed') then
    raise exception 'Invalid report status';
  end if;

  select * into v_report from public.reports where id = p_report_id;
  if not found then
    raise exception 'Report not found';
  end if;

  update public.reports
  set status = p_status,
      resolved_at = now(),
      resolution_note = coalesce(p_note, ''),
      moderator_id = auth.uid()
  where id = p_report_id;

  if p_remove_target then
    if v_report.target_type = 'review' then
      update public.reviews set status = 'removed' where id = v_report.target_id;
    elsif v_report.target_type = 'comment' then
      update public.comments set status = 'removed' where id = v_report.target_id;
    elsif v_report.target_type = 'code' then
      delete from public.codes where id = v_report.target_id;
    end if;
  end if;

  insert into public.audit_events (actor_id, action, target_type, target_id, note)
  values (
    auth.uid(),
    case when p_status = 'resolved' then 'report.resolved' else 'report.dismissed' end,
    v_report.target_type,
    v_report.target_id,
    coalesce(p_note, '')
  );
end;
$$;

grant execute on function public.moderate_review(uuid, text, text) to authenticated;
grant execute on function public.resolve_report(uuid, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage for review media
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'review-media',
  'review-media',
  true,
  52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime']
)
on conflict (id) do nothing;

drop policy if exists "review media public read" on storage.objects;
create policy "review media public read"
  on storage.objects for select
  using (bucket_id = 'review-media');

drop policy if exists "review media owner insert" on storage.objects;
create policy "review media owner insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'review-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "review media owner update" on storage.objects;
create policy "review media owner update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'review-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "review media owner delete" on storage.objects;
create policy "review media owner delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'review-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
