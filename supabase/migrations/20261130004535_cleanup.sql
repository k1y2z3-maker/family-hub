begin;
insert into fh_private.schema_versions(version) values('202611290010');
create table fh_private.image_gc(path text primary key,claimed_at timestamptz not null default now());
create or replace function public.unused_images() returns table(path text) language plpgsql security definer set search_path='' as $$
declare candidate text;begin
 for candidate in select o.name from storage.objects o where o.bucket_id='family-images' and o.created_at<now()-interval '31 days' and not exists(select from public.attachments a where a.path=o.name) and not exists(select from public.members m where m.avatar=o.name) and not exists(select from public.household h where h.cover=o.name) and not exists(select from public.uploads u where u.path=o.name) order by o.created_at limit 100 loop
 perform pg_advisory_xact_lock(hashtextextended(candidate,0));
 if not exists(select from public.uploads u where u.path=candidate) and not exists(select from public.attachments a where a.path=candidate) then insert into fh_private.image_gc(path) values(candidate) on conflict do nothing;end if;
 end loop;
 return query select g.path from fh_private.image_gc g order by claimed_at limit 100;end $$;
create function public.finished_image_gc(paths text[]) returns void language sql security definer set search_path='' as $$delete from fh_private.image_gc g where g.path=any(paths) and not exists(select from storage.objects o where o.bucket_id='family-images' and o.name=g.path)$$;
create or replace function public.reserve_restore_image(key text) returns void language plpgsql security definer set search_path='' as $$begin
 if not public.fh_admin() or key !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|jpg)$' then raise exception '無效的備份路徑';end if;
 perform pg_advisory_xact_lock(hashtextextended(key,0));if exists(select from fh_private.image_gc where path=key) then raise exception '圖片清理進行中，請稍後重試';end if;
 insert into public.uploads(path,owner,purpose) values(key,auth.uid(),'content') on conflict(path) do nothing;end $$;
create function fh_private.gc_guard() returns trigger language plpgsql security definer set search_path='' as $$begin perform pg_advisory_xact_lock(hashtextextended(new.path,0));if exists(select from fh_private.image_gc where path=new.path) then raise exception '附件清理進行中，請稍後還原';end if;return new;end $$;
create trigger guard_attached_image before insert or update of path on public.attachments for each row execute function fh_private.gc_guard();
revoke all on function public.finished_image_gc(text[]) from public,anon,authenticated;grant execute on function public.finished_image_gc(text[]) to service_role;
commit;
