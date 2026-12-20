begin;

lock table public.portfolio_entries in share row exclusive mode;

create table public.portfolio_work_metadata (
  entry_id uuid primary key references public.portfolio_entries(id) on delete cascade,
  title text not null default '',
  thumbnail_path text check (thumbnail_path like entry_id::text || '/%')
);

alter table public.portfolio_work_metadata enable row level security;
revoke all on public.portfolio_work_metadata from public, anon, authenticated;
grant select, insert, update on public.portfolio_work_metadata to authenticated;
create policy "Admin work metadata" on public.portfolio_work_metadata
  for all to authenticated
  using ((select public.is_portfolio_admin()))
  with check ((select public.is_portfolio_admin()));

-- Preserve existing Instagram titles in the private table. Brand and testimonial
-- titles remain in the public entries table.
insert into public.portfolio_work_metadata (entry_id, title)
select id, title
from public.portfolio_entries
where kind in ('reel', 'post') and title <> '';

update public.portfolio_entries
set title = ''
where kind in ('reel', 'post') and title <> '';

alter table public.portfolio_entries
  add constraint portfolio_work_titles_private
  check (kind not in ('reel', 'post') or title = '');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-work-thumbnails', 'portfolio-work-thumbnails', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp']);

create policy "Admin work thumbnail reads" on storage.objects
  for select to authenticated
  using (bucket_id = 'portfolio-work-thumbnails' and (select public.is_portfolio_admin()));

create policy "Admin work thumbnail uploads" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'portfolio-work-thumbnails' and (select public.is_portfolio_admin()));

create policy "Admin work thumbnail deletes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'portfolio-work-thumbnails' and (select public.is_portfolio_admin()));

create function public.save_portfolio_work(
  p_id uuid, p_is_new boolean, p_kind text, p_url text, p_status text,
  p_title text, p_replace_thumbnail boolean, p_thumbnail_path text
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  previous_thumbnail text;
  last_position integer;
  current_order uuid[];
begin
  if not public.is_portfolio_admin() then
    raise exception 'Portfolio editing access is required.' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('reel', 'post') then
    raise exception 'Expected an Instagram reel or post.' using errcode = '22023';
  end if;

  -- Serialize work entry writes with reordering and deletion.
  lock table public.portfolio_entries in share row exclusive mode;

  if p_is_new then
    select max(position) into last_position
    from public.portfolio_entries where kind in ('reel', 'post');
    if last_position = 2147483647 then
      -- Compact a list whose old manually assigned positions reached the integer limit.
      select array_agg(id order by position, id) into current_order
      from public.portfolio_entries where kind in ('reel', 'post');
      perform public.reorder_portfolio_work(current_order, current_order);
      last_position := cardinality(current_order) - 1;
    end if;

    -- A retry with the same entry UUID and URL keeps the original row and position.
    insert into public.portfolio_entries as entry (id, kind, url, status, position)
    values (p_id, p_kind, p_url, p_status, coalesce(last_position, -1) + 1)
    on conflict (id) do update set status = excluded.status
    where entry.kind = excluded.kind and entry.url = excluded.url;
    if not found then
      raise exception 'This entry ID is already in use. Reload the list before saving.' using errcode = '23505';
    end if;
  else
    update public.portfolio_entries
    set kind = p_kind, url = p_url, status = p_status
    where id = p_id and kind in ('reel', 'post');
    if not found then
      raise exception 'This entry no longer exists.' using errcode = 'P0002';
    end if;
  end if;

  if p_replace_thumbnail then
    select thumbnail_path into previous_thumbnail
    from public.portfolio_work_metadata where entry_id = p_id;
  end if;

  insert into public.portfolio_work_metadata as metadata (entry_id, title, thumbnail_path)
  values (p_id, p_title, case when p_replace_thumbnail then p_thumbnail_path end)
  on conflict (entry_id) do update
  set title = excluded.title,
      thumbnail_path = case when p_replace_thumbnail then excluded.thumbnail_path
                            else metadata.thumbnail_path end;

  if previous_thumbnail is distinct from p_thumbnail_path then
    return previous_thumbnail;
  end if;
  return null;
end;
$$;

create function public.delete_portfolio_work(p_id uuid)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  previous_thumbnail text;
begin
  if not public.is_portfolio_admin() then
    raise exception 'Portfolio editing access is required.' using errcode = '42501';
  end if;

  lock table public.portfolio_entries in share row exclusive mode;
  select thumbnail_path into previous_thumbnail
  from public.portfolio_work_metadata where entry_id = p_id;

  delete from public.portfolio_entries where id = p_id and kind in ('reel', 'post');
  if not found then
    raise exception 'This entry no longer exists.' using errcode = 'P0002';
  end if;
  return previous_thumbnail;
end;
$$;

create function public.reorder_portfolio_work(p_previous uuid[], p_order uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
declare
  current_order uuid[];
begin
  if not public.is_portfolio_admin() then
    raise exception 'Portfolio editing access is required.' using errcode = '42501';
  end if;

  lock table public.portfolio_entries in share row exclusive mode;
  select coalesce(array_agg(id order by position, id), '{}'::uuid[]) into current_order
  from public.portfolio_entries where kind in ('reel', 'post');

  if current_order is distinct from p_previous then
    raise exception 'The list changed. Try moving the entry again.' using errcode = '40001';
  end if;
  if p_order is null or
     array(select id from unnest(p_order) as ids(id) order by id) is distinct from
     array(select id from unnest(current_order) as ids(id) order by id) then
    raise exception 'The new order must include each work entry once.' using errcode = '22023';
  end if;

  update public.portfolio_entries as entry
  set position = (ordered.ordinality - 1)::integer
  from unnest(p_order) with ordinality as ordered(id, ordinality)
  where entry.id = ordered.id and entry.kind in ('reel', 'post')
    and entry.position is distinct from (ordered.ordinality - 1)::integer;
end;
$$;

revoke all on function public.save_portfolio_work(uuid, boolean, text, text, text, text, boolean, text) from public, anon, authenticated;
revoke all on function public.delete_portfolio_work(uuid) from public, anon, authenticated;
revoke all on function public.reorder_portfolio_work(uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.save_portfolio_work(uuid, boolean, text, text, text, text, boolean, text) to authenticated;
grant execute on function public.delete_portfolio_work(uuid) to authenticated;
grant execute on function public.reorder_portfolio_work(uuid[], uuid[]) to authenticated;

commit;
