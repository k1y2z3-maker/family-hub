begin;
create table public.polls(id uuid primary key default gen_random_uuid(),record_id uuid not null unique references public.records(id) on delete cascade,title text not null check(length(trim(title)) between 1 and 300),description text not null default '',mode text not null check(mode in ('single','multi','date')),options text[] not null check(cardinality(options) between 2 and 20),deadline timestamptz,changeable boolean not null default true);
create table public.votes(poll_id uuid not null references public.polls(id) on delete cascade,owner uuid not null references public.members(id),choices int[] not null,primary key(poll_id,owner));
create table public.notifications(id uuid primary key default gen_random_uuid(),owner uuid not null references public.members(id),record_id uuid references public.records(id) on delete cascade,kind text not null,dedupe text not null,at timestamptz not null default now(),seen boolean not null default false,pushed_at timestamptz,unique(owner,dedupe));
create index notice_owner on public.notifications(owner,at desc);
create table public.attachments(id uuid primary key default gen_random_uuid(),record_id uuid not null references public.records(id) on delete cascade,path text not null,bytes bigint not null check(bytes>0),unique(record_id,path));
do $$ declare t text;begin foreach t in array array['polls','votes','notifications','attachments'] loop execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);execute format('grant select on public.%I to authenticated',t);end loop;end $$;
create policy polls_read on public.polls for select using(public.fh_member());
create policy votes_read on public.votes for select using(public.fh_member());
create policy attachments_read on public.attachments for select using(public.fh_member());
create policy my_notices on public.notifications for select using(public.fh_member() and owner=auth.uid());
create policy notices_seen on public.notifications for update using(public.fh_member() and owner=auth.uid()) with check(public.fh_member() and owner=auth.uid());
grant update(seen) on public.notifications to authenticated;
create function public.save_preferences(patch jsonb) returns void language plpgsql security definer set search_path='' as $$begin if not public.fh_member() or jsonb_typeof(patch)<>'object' or octet_length(patch::text)>16000 then raise exception '無效的設定';end if;update public.preferences set value=value||patch where owner=auth.uid();end $$;
create function public.define_poll(rid uuid,payload jsonb) returns void language plpgsql security definer set search_path='' as $$
declare r public.records;opts text[];begin select * into strict r from public.records where id=rid for update;
 if not public.fh_member() or r.kind<>'discussion' or not fh_private.live(rid) or (r.created_by<>auth.uid() and not public.fh_admin()) then raise exception '無法修改此投票';end if;
 perform 1 from public.polls where record_id=rid for update;
 if exists(select from public.votes v join public.polls p on p.id=v.poll_id where p.record_id=rid) then raise exception '已有選票，無法修改選項';end if;
 opts=array(select trim(value) from jsonb_array_elements_text(payload->'options'));if exists(select from unnest(opts) x group by x having count(*)>1 or x='' or length(x)>160) then raise exception '選項需填寫且不能重複';end if;
 if payload->>'mode'='date' then perform (x::date) from unnest(opts) x;end if;
 insert into public.polls(record_id,title,description,mode,options,deadline,changeable) values(rid,payload->>'title',coalesce(payload->>'description',''),payload->>'mode',opts,nullif(payload->>'deadline','')::timestamptz,coalesce((payload->>'changeable')::boolean,true)) on conflict(record_id) do update set title=excluded.title,description=excluded.description,mode=excluded.mode,options=excluded.options,deadline=excluded.deadline,changeable=excluded.changeable;
 end $$;
create function public.cast_vote(pid uuid,selection int[]) returns void language plpgsql security definer set search_path='' as $$
declare p public.polls;begin select * into strict p from public.polls where id=pid for update;
 if not public.fh_member() or not fh_private.live(p.record_id) or p.deadline<=clock_timestamp() then raise exception '投票已截止或無權參與';end if;
 if selection is null or (p.mode<>'date' and cardinality(selection)<1) or (p.mode='single' and cardinality(selection)<>1) or exists(select from unnest(selection) i group by i having i is null or i<0 or i>=cardinality(p.options) or count(*)>1) then raise exception '選擇無效';end if;
 if not p.changeable and exists(select from public.votes where poll_id=pid and owner=auth.uid()) then raise exception '本投票限提交一次';end if;
 insert into public.votes values(pid,auth.uid(),selection) on conflict(poll_id,owner) do update set choices=excluded.choices;end $$;
create function fh_private.notify_record() returns trigger language plpgsql security definer set search_path='' as $$
declare recipient public.members;msg text;target uuid;begin
 if new.deleted_at is not null or new.archived_at is not null then return new;end if;
 for recipient in select m.* from public.members m join public.member_slots s on s.user_id=m.id where s.active and m.id<>auth.uid() loop
 msg=null;target=new.id;
 if new.kind='discussion' and tg_op='INSERT' then msg=case when new.category='家庭公告' then '公告' else '新討論' end;
 elsif new.kind='comment' and tg_op='INSERT' then target=new.parent_id;msg=case when position('@'||recipient.nickname in new.body)>0 then '提及' when exists(select from public.records where id=new.parent_id and created_by=recipient.id) then '回覆' else '新留言' end;
 elsif new.kind='task' and new.details->'assignees' ? recipient.id::text and (tg_op='INSERT' or not coalesce(old.details->'assignees' ? recipient.id::text,false)) then msg='指派';
 elsif new.kind='event' and tg_op='INSERT' then msg='活動';
 elsif tg_op='UPDATE' and new.details->>'conclusion' is distinct from old.details->>'conclusion' then msg='結論';end if;
 if msg is not null and coalesce((select (value->'notify'->>msg)::boolean from public.preferences where owner=recipient.id),msg not in ('新討論','新留言')) then insert into public.notifications(owner,record_id,kind,dedupe) values(recipient.id,target,msg,new.id||':'||new.version||':'||msg) on conflict do nothing;end if;
 end loop;return new;end $$;
create trigger notify_record after insert or update on public.records for each row execute function fh_private.notify_record();
create function fh_private.notify_poll() returns trigger language plpgsql security definer set search_path='' as $$begin
insert into public.notifications(owner,record_id,kind,dedupe) select user_id,new.record_id,'投票',new.id||':poll' from public.member_slots s where active and user_id<>auth.uid() and coalesce((select (value->'notify'->>'投票')::boolean from public.preferences where owner=s.user_id),true) on conflict do nothing;return new;end $$;
create trigger notify_poll after insert on public.polls for each row execute function fh_private.notify_poll();
revoke all on function public.cast_vote(uuid,int[]),public.define_poll(uuid,jsonb),public.save_preferences(jsonb) from public,anon;
grant execute on function public.cast_vote(uuid,int[]),public.define_poll(uuid,jsonb),public.save_preferences(jsonb) to authenticated;
alter publication supabase_realtime add table public.records,public.responses,public.polls,public.votes,public.notifications,public.household,public.categories,public.attachments,public.preferences,public.members,public.marks;
commit;
