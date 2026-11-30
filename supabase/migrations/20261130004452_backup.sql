begin;
create function public.export_family() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare name text;body jsonb='{}';v jsonb;paths jsonb;begin if not public.fh_admin() then raise exception '需要管理員';end if;
 foreach name in array array['household','members','categories','records','polls','votes','responses','attachments','revisions'] loop execute format('select coalesce(jsonb_agg(to_jsonb(t)),''[]'') from public.%I t',name) into v;body=jsonb_set(body,array[name],v);end loop;
 select coalesce(jsonb_agg(p),'[]') into paths from (select path p from public.attachments union select avatar from public.members where avatar is not null union select cover from public.household where cover is not null) x;
 return jsonb_build_object('format','Family Hub','schema',1,'app','1.0.0-rc.1','instance',(select instance_id from public.household),'exported_at',now(),'tables',body,'paths',paths);end $$;
create function public.backup_finished() returns void language plpgsql security definer set search_path='' as $$begin if not public.fh_admin() then raise exception '需要管理員';end if;update public.household set last_backup=now();end $$;
create function public.reserve_restore_image(key text) returns void language plpgsql security definer set search_path='' as $$begin
 if not public.fh_admin() or key !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|jpg)$' then raise exception '無效的備份路徑';end if;
 insert into public.uploads(path,owner,purpose) values(key,auth.uid(),'content') on conflict(path) do nothing;end $$;
create function public.restore_family(backup jsonb,apply boolean default false) returns jsonb language plpgsql security definer set search_path='' as $$
declare t jsonb=backup->'tables';n text;new_count int;dupes int;result jsonb;bad boolean;begin
 if not public.fh_admin() then raise exception '需要管理員';end if;
 if backup->>'format' is distinct from 'Family Hub' or backup->>'schema' is distinct from '1' or backup->>'instance' is distinct from (select instance_id::text from public.household) then raise exception '格式、版本或家庭識別不符';end if;
 foreach n in array array['household','members','categories','records','polls','votes','responses','attachments','revisions'] loop if jsonb_typeof(t->n) is distinct from 'array' then raise exception '備份缺少 %',n;end if;end loop;
 if jsonb_typeof(backup->'paths') is distinct from 'array' or exists(select from jsonb_array_elements_text(backup->'paths') k where k !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|jpg)$') then raise exception '無效的附件索引';end if;
 if exists(select from jsonb_to_recordset(t->'records') r(id uuid) group by id having count(*)>1 or id is null) then raise exception '備份包含重複 ID';end if;
 if exists(select from jsonb_to_recordset(t->'members') m(id uuid) where not exists(select from public.members x where x.id=m.id)) then raise exception '缺少原成員，請先在隔離專案完成身分對應';end if;
 if exists(select from jsonb_to_recordset(t->'attachments') a(path text) where not ((backup->'paths') ? a.path)) then raise exception '附件索引不完整';end if;
 lock table public.records in share row exclusive mode;
 select count(*) filter(where x.id is null),count(*) filter(where x.id is not null) into new_count,dupes from jsonb_to_recordset(t->'records') s(id uuid) left join public.records x using(id);
 begin
 insert into public.categories select * from jsonb_populate_recordset(null::public.categories,t->'categories') on conflict do nothing;
 insert into public.records select * from jsonb_populate_recordset(null::public.records,t->'records') on conflict(id) do nothing;
 with recursive links as (select id,parent_id,array[id] trail,false cycle from public.records where parent_id is not null union all select p.id,p.parent_id,c.trail||p.id,p.id=any(c.trail) from links c join public.records p on p.id=c.parent_id where not c.cycle) select exists(select from links where cycle) into bad;
 if bad then raise exception '還原資料含循環關聯';end if;
 insert into public.polls select * from jsonb_populate_recordset(null::public.polls,t->'polls') on conflict do nothing;
 insert into public.votes select * from jsonb_populate_recordset(null::public.votes,t->'votes') on conflict do nothing;
 insert into public.responses select * from jsonb_populate_recordset(null::public.responses,t->'responses') on conflict do nothing;
 insert into public.attachments select * from jsonb_populate_recordset(null::public.attachments,t->'attachments') on conflict do nothing;
 insert into public.revisions(record_id,actor,at,action,before_value,after_value) select r.record_id,r.actor,r.at,r.action,r.before_value,r.after_value from jsonb_populate_recordset(null::public.revisions,t->'revisions') r where not exists(select from public.revisions x where x.record_id=r.record_id and x.at=r.at and x.actor is not distinct from r.actor and x.action=r.action);
 if not apply then raise exception using errcode='P0400',message='preview';end if;
 if exists(select from jsonb_array_elements_text(backup->'paths') k where not exists(select from storage.objects where bucket_id='family-images' and name=k)) then raise exception '附件未完整上傳，交易已回復';end if;
 delete from public.uploads where owner=auth.uid() and (backup->'paths') ? path;
 exception when sqlstate 'P0400' then null;end;
 result=jsonb_build_object('new_records',new_count,'duplicates',dupes,'applied',apply);return result;end $$;
revoke all on function public.export_family(),public.backup_finished(),public.reserve_restore_image(text),public.restore_family(jsonb,boolean) from public,anon;
grant execute on function public.export_family(),public.backup_finished(),public.reserve_restore_image(text),public.restore_family(jsonb,boolean) to authenticated;
commit;
