-- Run after enabling pg_cron, pg_net and saving FAMILY_CRON_TOKEN in Vault.
-- The same random secret is held in Edge Function Secrets and Vault.
do $$begin if not exists(select from vault.decrypted_secrets where name='FAMILY_CRON_TOKEN') then raise exception '請先在 Vault 設定 FAMILY_CRON_TOKEN';end if;end $$;
select cron.schedule('family-hub-maintenance','*/10 * * * *',$job$
 select net.http_post(url:='https://whjlrshgjozyjembfevd.supabase.co/functions/v1/family-notify',headers:=jsonb_build_object('Content-Type','application/json','x-family-cron',(select decrypted_secret from vault.decrypted_secrets where name='FAMILY_CRON_TOKEN')),body:='{}'::jsonb);
$job$);
