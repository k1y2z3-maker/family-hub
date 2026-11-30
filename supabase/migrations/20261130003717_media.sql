begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('family-images','family-images',false,1048576,array['image/webp','image/jpeg']);
create table public.uploads(path text primary key,owner uuid not null references public.members(id),record_id uuid references public.records(id) on delete cascade,purpose text not null check(purpose in ('content','cover','avatar')),at timestamptz not null default now());
alter table public.uploads enable row level security;
revoke all on public.uploads from public,anon,authenticated;
create function fh_private.media_edit(r public.records) returns boolean language sql stable set search_path='' as $$ select public.fh_member() and fh_private.live(r.id) and (r.kind not in ('discussion','comment') or r.created_by=auth.uid() or public.fh_admin()) $$;
create function public.reserve_image(rid uuid,purpose_name text,extension text) returns text language plpgsql security definer set search_path='' as $$
declare key text;r public.records;begin
 if not public.fh_member() or extension not in ('webp','jpg') then raise exception '無法上傳';end if;
 if purpose_name='cover' and not public.fh_admin() then raise exception '需要管理員';end if;
 if purpose_name='content' then select * into strict r from public.records where id=rid for update;
 if not fh_private.media_edit(r) then raise exception '沒有修改圖片權限';end if;
 if (select count(*) from public.attachments where record_id=rid)+(select count(*) from public.uploads where record_id=rid and at>now()-interval '30 minutes')>=(case when r.kind='discussion' then 6 else 3 end) then raise exception '已達圖片上限';end if;end if;
 key=auth.uid()::text||'/'||gen_random_uuid()::text||'.'||extension;insert into public.uploads(path,owner,record_id,purpose) values(key,auth.uid(),rid,purpose_name);return key;end $$;
create function public.can_upload_image(key text) returns boolean language sql stable security definer set search_path='' as $$ select public.fh_member() and exists(select from public.uploads where owner=auth.uid() and path=key and at>now()-interval '30 minutes') $$;
create function public.image_visible(key text) returns boolean language sql stable security definer set search_path='' as $$select public.fh_member() and (exists(select from public.attachments where path=key) or exists(select from public.members where avatar=key) or exists(select from public.household where cover=key) or exists(select from public.uploads where owner=auth.uid() and path=key))$$;
create policy fh_private_image_read on storage.objects for select to authenticated using(bucket_id='family-images' and public.image_visible(name));
create policy fh_private_image_upload on storage.objects for insert to authenticated with check(bucket_id='family-images' and public.can_upload_image(name));
create function public.finish_image(key text) returns void language plpgsql security definer set search_path='' as $$
declare u public.uploads;r public.records;b bigint;begin select * into strict u from public.uploads where path=key and owner=auth.uid() for update;
 if not public.fh_member() then raise exception '家庭權限失效';end if;
 select (metadata->>'size')::bigint into strict b from storage.objects where bucket_id='family-images' and name=key;
 if u.purpose='content' then select * into strict r from public.records where id=u.record_id for update;if not fh_private.media_edit(r) then raise exception '無法修改附件';end if;
 if (select count(*) from public.attachments where record_id=r.id)>=(case when r.kind='discussion' then 6 else 3 end) then raise exception '已達附件上限';end if;
 insert into public.attachments(record_id,path,bytes) values(r.id,key,b);
 elsif u.purpose='avatar' then update public.members set avatar=key where id=auth.uid();
 elsif public.fh_admin() then update public.household set cover=key;else raise exception '需要管理員';end if;
 delete from public.uploads where path=key;end $$;
revoke update(avatar) on public.members from authenticated;
revoke update(cover) on public.household from authenticated;
revoke all on function public.reserve_image(uuid,text,text),public.can_upload_image(text),public.image_visible(text),public.finish_image(text) from public,anon;
grant execute on function public.reserve_image(uuid,text,text),public.can_upload_image(text),public.image_visible(text),public.finish_image(text) to authenticated;
commit;
