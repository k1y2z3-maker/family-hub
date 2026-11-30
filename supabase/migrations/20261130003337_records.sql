begin;
create table public.records(
 id uuid primary key default gen_random_uuid(),kind text not null check(kind in ('discussion','comment','task','shopping','list','item','event','exception','trip','stop','candidate','transport','stay','collection')),
 parent_id uuid references public.records(id) on delete cascade,source_id uuid references public.records(id) on delete set null,
 title text not null check(length(trim(title)) between 1 and 300),body text not null default '' check(length(body)<=64000),category text not null default '',status text not null default '',details jsonb not null default '{}' check(jsonb_typeof(details)='object' and octet_length(details::text)<64000),
 start_date date,end_date date,position integer not null default 0,pinned boolean not null default false,
 created_by uuid not null references public.members(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),activity_at timestamptz not null default now(),
 completed_by uuid references public.members(id),completed_at timestamptz,archived_at timestamptz,deleted_at timestamptz,deleted_by uuid references public.members(id),version int not null default 1,
 check(end_date is null or start_date is null or end_date>=start_date));
create index records_kind_activity on public.records(kind,pinned desc,activity_at desc);
create index records_parent on public.records(parent_id);
create index records_source on public.records(source_id);
create index records_dates on public.records(start_date,end_date);
create table public.revisions(id bigint generated always as identity primary key,record_id uuid not null references public.records(id) on delete cascade,actor uuid references public.members(id),at timestamptz not null default now(),action text not null,before_value jsonb,after_value jsonb);
create index history_record on public.revisions(record_id,id desc);
create table public.marks(owner uuid not null references public.members(id),record_id uuid not null references public.records(id) on delete cascade,kind text not null check(kind in ('read','bookmark')),at timestamptz not null default now(),primary key(owner,record_id,kind));
create table public.responses(owner uuid not null references public.members(id),record_id uuid not null references public.records(id) on delete cascade,kind text not null check(kind in ('reaction','rsvp')),value text not null, primary key(owner,record_id,kind));
create table public.drafts(owner uuid not null references public.members(id),key text not null,value jsonb not null,primary key(owner,key));
create table public.categories(id uuid primary key default gen_random_uuid(),scope text not null check(scope in ('discussion','shopping','collection')),name text not null check(length(trim(name)) between 1 and 64),position integer not null default 0,archived boolean not null default false,unique(scope,name));
insert into public.categories(scope,name,position) select s,n,p from (values('discussion',array['家庭公告','一般討論','家庭活動','旅遊規劃','生活資訊','採買與購物','其他']),('shopping',array['超市採買','Costco','家居用品','網路購物','其他']),('collection',array['餐廳收藏','景點收藏','實用連結','家庭筆記','家電及物品','保固資訊','願望清單','其他'])) as c(s,names) cross join lateral unnest(names) with ordinality as t(n,p);
do $$ declare t text;begin foreach t in array array['records','revisions','marks','responses','drafts','categories'] loop execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);execute format('grant select on public.%I to authenticated',t);end loop;end $$;
create policy visible_records on public.records for select using(public.fh_member());
create policy visible_history on public.revisions for select using(public.fh_member());
create policy my_marks on public.marks for select using(public.fh_member() and owner=auth.uid());
create policy shared_responses on public.responses for select using(public.fh_member());
create policy my_drafts on public.drafts for all using(public.fh_member() and owner=auth.uid()) with check(public.fh_member() and owner=auth.uid());
grant insert,update,delete on public.drafts to authenticated;
create policy common_categories on public.categories for select using(public.fh_member());
create policy category_insert on public.categories for insert with check(public.fh_admin() or (scope='shopping' and public.fh_member()));
create policy category_edit on public.categories for update using(public.fh_admin()) with check(public.fh_admin());
grant insert(scope,name,position),update(name,position,archived) on public.categories to authenticated;
create function fh_private.live(rid uuid) returns boolean language sql stable set search_path='' as $$
 with recursive tree as (select id,parent_id,deleted_at,archived_at from public.records where id=rid union all select p.id,p.parent_id,p.deleted_at,p.archived_at from public.records p join tree c on c.parent_id=p.id) select coalesce(bool_and(deleted_at is null and archived_at is null),false) from tree
$$;
create function public.write_record(rid uuid,expected int,payload jsonb,operation text default 'save') returns public.records language plpgsql security definer set search_path='' as $$
declare r public.records;oldrow public.records;p public.records; actor uuid=auth.uid();k text=payload->>'kind';par uuid=nullif(payload->>'parent_id','')::uuid;src uuid=nullif(payload->>'source_id','')::uuid;begin
 if not public.fh_member() then raise exception using errcode='42501',message='家庭權限已失效';end if;
 if expected=0 and operation='save' then
 if par is not null then select * into strict p from public.records where id=par for share;if not fh_private.live(par) then raise exception '上層項目已移除';end if;end if;
 if not (case when k='comment' then coalesce(p.kind='discussion',false) when k='item' then coalesce(p.kind in ('list','task'),false) when k in ('stop','candidate','transport','stay') then coalesce(p.kind='trip',false) when k='exception' then coalesce(p.kind='event',false) when k in ('task','list','shopping') then par is null or p.kind in ('event','trip') else par is null end) then raise exception '不適用的上層項目'; end if;
 if src is not null and not fh_private.live(src) then raise exception '來源已失效';end if;
 insert into public.records(id,kind,parent_id,source_id,title,body,category,status,details,start_date,end_date,position,created_by) values(rid,k,par,src,trim(payload->>'title'),coalesce(payload->>'body',''),coalesce(payload->>'category',''),coalesce(payload->>'status',''),coalesce(payload->'details','{}'),nullif(payload->>'start_date','')::date,nullif(payload->>'end_date','')::date,coalesce((payload->>'position')::int,0),actor) returning * into r;
 if k='comment' then update public.records set activity_at=now() where id=par;end if;
 else
 select * into strict oldrow from public.records where id=rid for update;
 if expected<>oldrow.version or expected is null then raise exception using errcode='40001',message='其他家人已修改這筆資料。請保留輸入並重新載入最新版本。';end if;
 if operation not in ('save','pin','conclusion','complete','reopen','archive','unarchive','delete','restore','position') then raise exception '未知操作';end if;
 if (operation in ('save','delete','restore','archive','unarchive') and oldrow.kind in ('discussion','comment') and oldrow.created_by<>actor and not public.fh_admin()) then raise exception '僅作者或管理員可修改';end if;
 if operation in ('pin','conclusion') and oldrow.kind<>'discussion' then raise exception '限討論';end if;
 if operation in ('complete','reopen') and oldrow.kind not in ('task','shopping','item') then raise exception '無法勾選此項';end if;
 if operation='position' and oldrow.kind not in ('item','stop','candidate','shopping') then raise exception '無法排序此項';end if;
 if oldrow.parent_id is not null and not fh_private.live(oldrow.parent_id) then raise exception '請先還原上層項目';end if;
 if oldrow.deleted_at is not null and operation<>'restore' then raise exception '項目已刪除';end if;
 if oldrow.archived_at is not null and operation not in ('restore','unarchive','delete') then raise exception '項目已封存';end if;
 if operation='restore' and oldrow.deleted_at<now()-interval '30 days' then raise exception '已超過還原期限';end if;
 r=oldrow;
 case operation
 when 'save' then r.title=trim(payload->>'title');r.body=coalesce(payload->>'body','');r.category=coalesce(payload->>'category','');r.status=coalesce(payload->>'status',oldrow.status);r.details=coalesce(payload->'details','{}');r.start_date=nullif(payload->>'start_date','')::date;r.end_date=nullif(payload->>'end_date','')::date;
 when 'pin' then r.pinned=not r.pinned;
 when 'conclusion' then r.details=jsonb_set(r.details,'{conclusion}',to_jsonb(coalesce(payload->>'conclusion','')));r.status=coalesce(payload->>'status',r.status);
 when 'complete' then r.completed_at=coalesce(r.completed_at,now());r.completed_by=coalesce(r.completed_by,actor);
 when 'reopen' then r.completed_at=null;r.completed_by=null;
 when 'archive' then r.archived_at=now();
 when 'unarchive' then r.archived_at=null;
 when 'delete' then r.deleted_at=now();r.deleted_by=actor;
 when 'restore' then r.deleted_at=null;r.deleted_by=null;
 when 'position' then r.position=(payload->>'position')::int;
 end case;
 update public.records set title=r.title,body=r.body,category=r.category,status=r.status,details=r.details,start_date=r.start_date,end_date=r.end_date,position=r.position,pinned=r.pinned,completed_at=r.completed_at,completed_by=r.completed_by,archived_at=r.archived_at,deleted_at=r.deleted_at,deleted_by=r.deleted_by,updated_at=now(),activity_at=now(),version=version+1 where id=rid returning * into r;
 end if;
 insert into public.revisions(record_id,actor,action,before_value,after_value) values(r.id,actor,case when expected=0 then 'create' else operation end,case when expected>0 then to_jsonb(oldrow) end,to_jsonb(r));
 return r;end $$;
create function public.mark_record(rid uuid,mark text,enabled boolean default true) returns void language plpgsql security definer set search_path='' as $$begin
 if not public.fh_member() then raise exception '無家庭權限';end if;
 if enabled then insert into public.marks(owner,record_id,kind) values(auth.uid(),rid,mark) on conflict(owner,record_id,kind) do update set at=now();else delete from public.marks where record_id=rid and owner=auth.uid() and kind=mark;end if;end $$;
create function public.respond(rid uuid,mode text,answer text) returns void language plpgsql security definer set search_path='' as $$begin
 if not public.fh_member() or not fh_private.live(rid) then raise exception '無家庭權限或項目已封存';end if;
 if not ((mode='reaction' and answer in ('❤️','👍','🎉')) or (mode='rsvp' and answer in ('參加','不參加','尚未確認') and exists(select from public.records where id=rid and kind='event'))) then raise exception '無效回應';end if;
 insert into public.responses values(auth.uid(),rid,mode,answer) on conflict(owner,record_id,kind) do update set value=excluded.value;end $$;
create function public.announcement_reads(rid uuid) returns bigint language sql stable security definer set search_path='' as $$ select count(*) from public.marks m join public.records r on r.id=m.record_id where public.fh_member() and r.kind='discussion' and r.category='家庭公告' and m.record_id=rid and m.kind='read' and m.at>=r.updated_at $$;
revoke all on function public.write_record(uuid,int,jsonb,text),public.mark_record(uuid,text,boolean),public.respond(uuid,text,text),public.announcement_reads(uuid) from public,anon;
grant execute on function public.write_record(uuid,int,jsonb,text),public.mark_record(uuid,text,boolean),public.respond(uuid,text,text),public.announcement_reads(uuid) to authenticated;
commit;
