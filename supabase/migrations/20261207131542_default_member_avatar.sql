alter table public.member_slots add column default_avatar text;
alter table public.uploads add column avatar_slot smallint references public.member_slots(slot);
create function public.reserve_default_avatar(slot_no smallint, extension text) returns text language plpgsql security definer set search_path='' as $$
declare k text; begin
 if not public.fh_admin() or extension not in ('webp','jpg') then raise exception '需要管理員'; end if;
 perform 1 from public.member_slots where slot=slot_no and active and role='member' and user_id is null for update;
 if not found then raise exception '僅能設定尚未登入的成員'; end if;
 k=auth.uid()::text||'/'||gen_random_uuid()::text||'.'||extension;
 insert into public.uploads(path,owner,purpose,avatar_slot) values(k,auth.uid(),'avatar',slot_no);
 return k; end $$;
create function public.finish_default_avatar(key text) returns void language plpgsql security definer set search_path='' as $$
declare u public.uploads; begin
 if not public.fh_admin() then raise exception '需要管理員'; end if;
 select * into strict u from public.uploads where path=key and owner=auth.uid() and avatar_slot is not null and purpose='avatar' and at>now()-interval '30 minutes' for update;
 perform pg_advisory_xact_lock(hashtextextended(key,0));
 if exists(select from fh_private.image_gc where path=key) or not exists(select from storage.objects where bucket_id='family-images' and name=key and (metadata->>'size')::bigint between 1 and 1048576) then raise exception '圖片尚未完成上傳'; end if;
 update public.member_slots set default_avatar=key where slot=u.avatar_slot and active and role='member' and user_id is null;
 if not found then raise exception '成員已登入或停用'; end if;
 delete from public.uploads where path=key;
 end $$;
revoke all on function public.reserve_default_avatar(smallint,text), public.finish_default_avatar(text) from public,anon;
grant execute on function public.reserve_default_avatar(smallint,text), public.finish_default_avatar(text) to authenticated;
create or replace function public.claim_membership() returns jsonb language plpgsql security definer set search_path='' as $$
declare addr text; s public.member_slots; begin
 if auth.uid() is null or (auth.jwt()->'app_metadata'->>'provider') is distinct from 'google' then raise exception '需要 Google 身分'; end if;
 select lower(i.identity_data->>'email') into addr from auth.identities i where i.user_id=auth.uid() and i.provider='google' and i.identity_data->>'email_verified'='true';
 select * into s from public.member_slots where email=addr and active and (user_id is null or user_id=auth.uid()) for update;
 if not found then raise exception using errcode='42501',message='此帳號尚未授權或已停用'; end if;
 update public.member_slots set user_id=auth.uid(),default_avatar=null where slot=s.slot;
 insert into public.members(id,nickname,avatar) values(auth.uid(),'家人 '||s.slot,s.default_avatar) on conflict do nothing;
 insert into public.preferences(owner) values(auth.uid()) on conflict do nothing;
 return jsonb_build_object('id',auth.uid(),'role',s.role); end $$;
create or replace function public.image_visible(key text) returns boolean language sql stable security definer set search_path='' as $$
select public.fh_member() and (exists(select from public.attachments where path=key) or exists(select from public.members where avatar=key) or exists(select from public.household where cover=key) or exists(select from public.uploads where owner=auth.uid() and path=key) or (public.fh_admin() and exists(select from public.member_slots where default_avatar=key))) $$;
create or replace function public.unused_images() returns table(path text) language plpgsql security definer set search_path='' as $$
declare candidate text;begin
 for candidate in select o.name from storage.objects o where o.bucket_id='family-images' and o.created_at<now()-interval '31 days' and not exists(select from public.attachments a where a.path=o.name) and not exists(select from public.members m where m.avatar=o.name) and not exists(select from public.household h where h.cover=o.name) and not exists(select from public.uploads u where u.path=o.name) and not exists(select from public.member_slots s where s.default_avatar=o.name) order by o.created_at limit 100 loop
 perform pg_advisory_xact_lock(hashtextextended(candidate,0));
 if not exists(select from public.uploads u where u.path=candidate) and not exists(select from public.attachments a where a.path=candidate) and not exists(select from public.members m where m.avatar=candidate) and not exists(select from public.household h where h.cover=candidate) and not exists(select from public.member_slots s where s.default_avatar=candidate) then insert into fh_private.image_gc(path) values(candidate) on conflict do nothing;end if;
 end loop;
 return query select g.path from fh_private.image_gc g order by claimed_at limit 100;end $$;