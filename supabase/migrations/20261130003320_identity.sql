begin;
create schema fh_private;
revoke all on schema fh_private from public,anon,authenticated;
create table public.household (
 id boolean primary key default true check(id), name text not null default 'Family Hub',
 symbol text not null default '家',cover text, updated_at timestamptz not null default now(),last_backup timestamptz
);
insert into public.household(id) values(true);
create table public.member_slots(
 slot smallint primary key check(slot between 1 and 4),email text unique not null check(email=lower(trim(email)) and position('@' in email)>1),
 role text not null check(role in ('admin','member')),active boolean not null default true,user_id uuid unique references auth.users(id)
);
create table public.members(
 id uuid primary key references auth.users(id),nickname text not null check(length(nickname) between 1 and 60),color text not null default '#956344' check(color~'^#[0-9a-fA-F]{6}$'),avatar text
);
create table public.preferences(owner uuid primary key references public.members(id),value jsonb not null default '{}' check(jsonb_typeof(value)='object'));
create function public.fh_member() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.member_slots where active and user_id=auth.uid()) and coalesce(auth.jwt()->'app_metadata'->>'provider'='google',false)
$$;
create function public.fh_admin() returns boolean language sql stable security definer set search_path='' as $$
 select public.fh_member() and exists(select from public.member_slots where user_id=auth.uid() and role='admin')
$$;
create function public.claim_membership() returns jsonb language plpgsql security definer set search_path='' as $$
declare addr text; s public.member_slots; begin
 if auth.uid() is null or (auth.jwt()->'app_metadata'->>'provider') is distinct from 'google' then raise exception '需要 Google 身分'; end if;
 select lower(i.identity_data->>'email') into addr from auth.identities i where i.user_id=auth.uid() and i.provider='google' and i.identity_data->>'email_verified'='true';
 select * into s from public.member_slots where email=addr and active and (user_id is null or user_id=auth.uid()) for update;
 if not found then raise exception using errcode='42501',message='此帳號尚未授權或已停用'; end if;
 update public.member_slots set user_id=auth.uid() where slot=s.slot;
 insert into public.members(id,nickname) values(auth.uid(),'家人 '||s.slot) on conflict do nothing;
 insert into public.preferences(owner) values(auth.uid()) on conflict do nothing;
 return jsonb_build_object('id',auth.uid(),'role',s.role); end $$;
create function public.family_members() returns table(id uuid,nickname text,color text,avatar text,role text,active boolean) language sql stable security definer set search_path='' as $$
 select m.id,m.nickname,m.color,m.avatar,s.role,s.active from public.members m join public.member_slots s on s.user_id=m.id where public.fh_member() order by s.slot
$$;
create function public.set_member(slot_no smallint,enabled boolean,member_role text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.fh_admin() then raise exception '需要管理員'; end if;
 lock table public.member_slots in share row exclusive mode;
 if exists(select from public.member_slots where slot=slot_no and user_id=auth.uid()) and (not enabled or member_role<>'admin') then raise exception '請由另一位管理員修改你的管理權限'; end if;
 update public.member_slots set active=enabled,role=member_role where slot=slot_no;
end $$;
alter table public.household enable row level security;
alter table public.member_slots enable row level security;
alter table public.members enable row level security;
alter table public.preferences enable row level security;
revoke all on public.household,public.member_slots,public.members,public.preferences from public,anon,authenticated;
grant select on public.household,public.members,public.preferences,public.member_slots to authenticated;
grant update(name,symbol,cover) on public.household to authenticated;
grant update(nickname,color,avatar) on public.members to authenticated;
grant update(value) on public.preferences to authenticated;
create policy household_read on public.household for select using(public.fh_member());
create policy household_edit on public.household for update using(public.fh_admin()) with check(public.fh_admin());
create policy slots_admin on public.member_slots for select using(public.fh_admin());
create policy member_read on public.members for select using(public.fh_member());
create policy profile_edit on public.members for update using(public.fh_member() and id=auth.uid()) with check(public.fh_member() and id=auth.uid());
create policy private_settings on public.preferences for select using(public.fh_member() and owner=auth.uid());
create policy private_settings_edit on public.preferences for update using(public.fh_member() and owner=auth.uid()) with check(public.fh_member() and owner=auth.uid());
revoke all on function public.fh_member(),public.fh_admin(),public.claim_membership(),public.family_members(),public.set_member(smallint,boolean,text) from public,anon;
grant execute on function public.fh_member(),public.fh_admin(),public.claim_membership(),public.family_members(),public.set_member(smallint,boolean,text) to authenticated;
commit;
