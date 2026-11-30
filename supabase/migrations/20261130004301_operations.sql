begin;
alter table public.household add column instance_id uuid not null default gen_random_uuid();
create function public.read_all() returns void language plpgsql security definer set search_path='' as $$begin
 if not public.fh_member() then raise exception '無家庭權限';end if;
 insert into public.marks(owner,record_id,kind) select auth.uid(),id,'read' from public.records where kind='discussion' and deleted_at is null on conflict(owner,record_id,kind) do update set at=now();end $$;
create function public.move_item(rid uuid,anchor uuid) returns void language plpgsql security definer set search_path='' as $$declare r public.records;ids uuid[];begin
 if not public.fh_member() then raise exception '無家庭權限';end if;
 select * into strict r from public.records where id=rid;if not fh_private.live(rid) or r.kind not in ('item','stop','shopping') then raise exception '無法排序';end if;
 perform pg_advisory_xact_lock(hashtext(coalesce(r.parent_id::text,'shopping')));
 if rid=anchor then return;end if;
 select array_agg(id order by position,created_at,id) into ids from public.records where parent_id is not distinct from r.parent_id and kind=r.kind and id<>rid and deleted_at is null and archived_at is null;
 if array_position(ids,anchor) is null then raise exception '排序目標不存在';end if;
 ids=ids[:array_position(ids,anchor)-1]||array[rid]||ids[array_position(ids,anchor):];
 update public.records x set position=t.nr,updated_at=now(),version=version+1 from unnest(ids) with ordinality t(id,nr) where x.id=t.id and x.position<>t.nr;end $$;
create unique index one_exception_per_day on public.records(parent_id,(details->>'original')) where kind='exception' and deleted_at is null;
create function public.clone_plan(rid uuid,copy_candidates boolean default true,copy_prep boolean default true) returns uuid language plpgsql security definer set search_path='' as $$
declare base public.records;n public.records;src public.records;child public.records;made public.records;payload jsonb;begin
 if not public.fh_member() then raise exception '無家庭權限';end if;
 select * into strict base from public.records where id=rid and kind in ('trip','list') and deleted_at is null for share;
 n=public.write_record(gen_random_uuid(),0,jsonb_build_object('kind',base.kind,'title',left(base.title,290)||'（副本）','status',case when base.kind='trip' then '構想中' else '' end,'details',jsonb_strip_nulls(jsonb_build_object('destination',base.details->>'destination'))));
 for src in select * from public.records where parent_id=rid and deleted_at is null and archived_at is null and (kind in ('item','stop') or (kind='candidate' and copy_candidates) or (kind in ('task','list','shopping') and copy_prep)) order by position,created_at loop
 payload=jsonb_build_object('kind',src.kind,'title',src.title,'parent_id',n.id,'position',src.position,'category',src.category,'details',jsonb_strip_nulls(jsonb_build_object('place',src.details->>'place','day',src.details->>'day','quantity',src.details->>'quantity','maps',src.details->>'maps','type',src.details->>'type')));
 made=public.write_record(gen_random_uuid(),0,payload);
 for child in select * from public.records where parent_id=src.id and kind='item' and deleted_at is null and archived_at is null loop
 perform public.write_record(gen_random_uuid(),0,jsonb_build_object('kind','item','title',child.title,'parent_id',made.id,'position',child.position,'details',jsonb_strip_nulls(jsonb_build_object('quantity',child.details->>'quantity'))));end loop;end loop;
 return n.id;end $$;
create function public.rename_category(cid uuid,new_name text) returns void language plpgsql security definer set search_path='' as $$declare c public.categories;begin
 if not public.fh_admin() then raise exception '需要管理員';end if;select * into strict c from public.categories where id=cid for update;
 if c.scope='discussion' and c.name='家庭公告' then raise exception '家庭公告是系統識別分類';end if;
 update public.categories set name=trim(new_name) where id=cid;
 update public.records set category=trim(new_name),version=version+1,updated_at=now() where kind=c.scope and category=c.name;end $$;
create table fh_private.repeated_tasks(original uuid primary key references public.records(id) on delete cascade,next_id uuid references public.records(id) on delete set null);
create function fh_private.repeat_task() returns trigger language plpgsql security definer set search_path='' as $$declare due date;step integer;item public.records;next_id uuid=gen_random_uuid();begin
 if new.kind<>'task' or new.start_date is null or old.completed_at is not null or new.completed_at is null or new.details->>'repeat' not in ('每週','每月','每年') or new.details->>'repeat' is null then return new;end if;
 step=greatest(1,least(100,coalesce(nullif(new.details->>'interval','')::int,1)));
 due=(new.start_date+step*(case new.details->>'repeat' when '每週' then interval '1 week' when '每月' then interval '1 month' else interval '1 year' end))::date;
 if due>nullif(new.details->>'until','')::date or exists(select from fh_private.repeated_tasks where original=new.id) then return new;end if;
 perform public.write_record(next_id,0,to_jsonb(new)||jsonb_build_object('start_date',due,'end_date',null,'source_id',new.id,'status','尚未開始'));
 insert into fh_private.repeated_tasks values(new.id,next_id);
 for item in select * from public.records where parent_id=new.id and kind='item' and deleted_at is null loop perform public.write_record(gen_random_uuid(),0,to_jsonb(item)||jsonb_build_object('parent_id',next_id));end loop;return new;end $$;
create trigger repeat_task after update of completed_at on public.records for each row execute function fh_private.repeat_task();
create function public.purge_record(rid uuid) returns void language plpgsql security definer set search_path='' as $$begin if not public.fh_admin() then raise exception '需要管理員';end if;delete from public.records where id=rid and deleted_at <= now() - interval '30 days';
 if not found then raise exception '最近刪除保留 30 天，期滿後才能永久刪除';end if;end $$;
create function public.system_health() returns jsonb language plpgsql stable security definer set search_path='' as $$begin if not public.fh_admin() then raise exception '需要管理員';end if;
 return jsonb_build_object('schema','202611290005','members',(select count(*) from public.member_slots where active),'files',(select count(*) from storage.objects where bucket_id='family-images'),'bytes',(select coalesce(sum((metadata->>'size')::bigint),0) from storage.objects where bucket_id='family-images'),'last_push',(select max(pushed_at) from public.notifications));end $$;
revoke all on function public.read_all(),public.move_item(uuid,uuid),public.clone_plan(uuid,boolean,boolean),public.rename_category(uuid,text),public.purge_record(uuid),public.system_health() from public,anon;
grant execute on function public.read_all(),public.move_item(uuid,uuid),public.clone_plan(uuid,boolean,boolean),public.rename_category(uuid,text),public.purge_record(uuid),public.system_health() to authenticated;
commit;
