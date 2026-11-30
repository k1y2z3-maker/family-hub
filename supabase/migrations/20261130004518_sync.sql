begin;
create table fh_private.changes(scope text not null,owner text not null default '',revision bigint not null default 1,primary key(scope,owner));
create function fh_private.changed() returns trigger language plpgsql security definer set search_path='' as $$declare who text='';begin
 if tg_table_name in ('preferences','marks','notifications') then who=case when tg_op='DELETE' then old.owner::text else new.owner::text end;end if;
 insert into fh_private.changes(scope,owner) values(tg_table_name,who) on conflict(scope,owner) do update set revision=fh_private.changes.revision+1;
 return null;end $$;
do $$declare t text;begin foreach t in array array['records','members','member_slots','household','preferences','categories','marks','responses','polls','votes','notifications','attachments'] loop
execute format('create trigger fh_clock after insert or update or delete on public.%I for each row execute function fh_private.changed()',t);end loop;end $$;
create function public.sync_versions() returns jsonb language sql stable security definer set search_path='' as $$select case when public.fh_member() then coalesce(jsonb_object_agg(scope,revision),'{}') else null end from fh_private.changes where owner='' or owner=auth.uid()::text$$;
create function public.record_index() returns table(id uuid,version int,activity_at timestamptz) language sql stable security invoker set search_path='' as $$ select r.id,r.version,r.activity_at from public.records r order by r.id $$;
create function fh_private.validate_details() returns trigger language plpgsql set search_path='' as $$declare k text;v text;begin
 foreach k in array array['day','interval','reminder'] loop v=new.details->>k;if nullif(v,'') is not null and (v !~ '^[0-9]{1,3}$' or v::int>366 or (k<>'reminder' and v::int=0)) then raise exception '日期間隔或提醒天數無效';end if;end loop;
 foreach k in array array['until','original','purchase','warranty'] loop v=new.details->>k;if nullif(v,'') is not null then perform v::date;end if;end loop;
 foreach k in array array['startTime','endTime'] loop v=new.details->>k;if nullif(v,'') is not null then perform v::time;end if;end loop;
 if new.kind='event' and new.start_date is null then raise exception '請填寫活動開始日期';end if;
 if new.kind='exception' and (nullif(new.details->>'original','') is null or new.start_date is null) then raise exception '請提供原定與調整後的日期';end if;
 if new.kind='event' and coalesce(new.end_date,new.start_date)=new.start_date and nullif(new.details->>'startTime','')::time>nullif(new.details->>'endTime','')::time then raise exception '結束時間早於開始時間';end if;
 if new.details ? 'assignees' and (jsonb_typeof(new.details->'assignees')<>'array' or jsonb_array_length(new.details->'assignees')>4) then raise exception '成員資料無效';end if;
 if jsonb_typeof(new.details->'assignees')='array' and exists(select from jsonb_array_elements_text(new.details->'assignees') m where not exists(select from public.members p where p.id::text=m)) then raise exception '請選擇有效成員';end if;
 return new;end $$;
create trigger validate_fields before insert or update of details,start_date,end_date on public.records for each row execute function fh_private.validate_details();
create function fh_private.validate_prefs() returns trigger language plpgsql set search_path='' as $$declare k text;begin
 foreach k in array array['quietStart','quietEnd'] loop if nullif(new.value->>k,'') is not null then perform (new.value->>k)::time;end if;end loop;
 if new.value ? 'notify' and exists(select from jsonb_each(new.value->'notify') x where jsonb_typeof(x.value)<>'boolean') then raise exception '通知偏好須為開關';end if;return new;end $$;
create trigger validate_prefs before update on public.preferences for each row execute function fh_private.validate_prefs();
create function fh_private.copy_linked_images() returns trigger language plpgsql security definer set search_path='' as $$begin
 if new.source_id is not null and new.kind in ('shopping','candidate','stop','discussion','event','trip','collection') then insert into public.attachments(record_id,path,bytes) select new.id,path,bytes from public.attachments where record_id=new.source_id order by id limit 3 on conflict do nothing;end if;return new;end $$;
create trigger copy_linked_images after insert on public.records for each row execute function fh_private.copy_linked_images();
create function public.large_images() returns table(path text,bytes bigint) language plpgsql security definer set search_path='' as $$begin if not public.fh_admin() then raise exception '需要管理員';end if;return query select name,(metadata->>'size')::bigint from storage.objects where bucket_id='family-images' order by (metadata->>'size')::bigint desc limit 10;end $$;
revoke all on function public.sync_versions(),public.record_index(),public.large_images() from public,anon;
grant execute on function public.sync_versions(),public.record_index(),public.large_images() to authenticated;
commit;
