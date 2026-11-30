-- Supabase SQL Editor only. Replace the four strings here in the private editor.
-- Validation prevents accidental placeholder registration. Existing slots cause
-- a transaction rollback. Routine role/active changes are made inside the app.
begin;
do $$declare addresses text[]=array['ADMIN_GOOGLE_EMAIL','MEMBER_2_GOOGLE_EMAIL','MEMBER_3_GOOGLE_EMAIL','MEMBER_4_GOOGLE_EMAIL'];begin
 if exists(select from unnest(addresses) e where position('@' in e)<2) then raise exception '請先在私人 SQL Editor 填入四個真實 Google Email';end if;
 insert into public.member_slots(slot,email,role) select n,lower(trim(e)),case when n=1 then 'admin' else 'member' end from unnest(addresses) with ordinality s(e,n);end $$;
commit;
