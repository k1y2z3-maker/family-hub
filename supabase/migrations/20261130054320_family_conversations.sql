alter table public.member_slots drop constraint member_slots_slot_check, add constraint member_slots_slot_check check(slot>=1);
create or replace function public.write_record(rid uuid,expected int,payload jsonb,operation text default 'save') returns public.records language plpgsql security definer set search_path='' as $$
declare r public.records;oldrow public.records;p public.records; actor uuid=auth.uid();k text=payload->>'kind';par uuid=nullif(payload->>'parent_id','')::uuid;src uuid=nullif(payload->>'source_id','')::uuid;begin
 if not public.fh_member() then raise exception using errcode='42501',message='家庭權限已失效';end if;
 if expected=0 and operation='save' then
 if par is not null then select * into strict p from public.records where id=par for update;if not fh_private.live(par) then raise exception '上層項目已移除';end if;end if;
 if not (case when k='comment' then coalesce(p.kind in ('discussion','task','shopping','event','trip'),false) when k='item' then coalesce(p.kind in ('list','task'),false) when k in ('stop','candidate','transport','stay') then coalesce(p.kind='trip',false) when k='exception' then coalesce(p.kind='event',false) when k in ('task','list','shopping') then par is null or p.kind in ('event','trip') else par is null end) then raise exception '不適用的上層項目'; end if;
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
create or replace function fh_private.validate_details() returns trigger language plpgsql set search_path='' as $$declare k text;v text;begin
 foreach k in array array['day','interval','reminder'] loop v=new.details->>k;if nullif(v,'') is not null and (v !~ '^[0-9]{1,3}$' or v::int>366 or (k<>'reminder' and v::int=0)) then raise exception '日期間隔或提醒天數無效';end if;end loop;
 foreach k in array array['until','original','purchase','warranty'] loop v=new.details->>k;if nullif(v,'') is not null then perform v::date;end if;end loop;
 foreach k in array array['startTime','endTime'] loop v=new.details->>k;if nullif(v,'') is not null then perform v::time;end if;end loop;
 if new.kind='event' and new.start_date is null then raise exception '請填寫活動開始日期';end if;
 if new.kind='exception' and (nullif(new.details->>'original','') is null or new.start_date is null) then raise exception '請提供原定與調整後的日期';end if;
 if new.kind='event' and coalesce(new.end_date,new.start_date)=new.start_date and nullif(new.details->>'startTime','')::time>nullif(new.details->>'endTime','')::time then raise exception '結束時間早於開始時間';end if;
 if new.details ? 'assignees' and (jsonb_typeof(new.details->'assignees')<>'array') then raise exception '成員資料無效';end if;
 if jsonb_typeof(new.details->'assignees')='array' and exists(select from jsonb_array_elements_text(new.details->'assignees') m where not exists(select from public.members p where p.id::text=m)) then raise exception '請選擇有效成員';end if;
 return new;end $$;
