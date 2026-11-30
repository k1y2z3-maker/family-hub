import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
export const ids = [
  "10000000-0000-4000-8000-000000000001",
  "10000000-0000-4000-8000-000000000002",
  "10000000-0000-4000-8000-000000000003",
];
export async function database() {
  const db = new PGlite();
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;
 create table auth.users(id uuid primary key);create table auth.identities(user_id uuid,provider text,identity_data jsonb);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
 create function auth.jwt() returns jsonb language sql stable as $$ select '{"app_metadata":{"provider":"google"}}'::jsonb $$;
 grant usage on schema auth to authenticated,anon;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb default '{}',created_at timestamptz default now());
 alter table storage.objects enable row level security;grant usage on schema storage to authenticated,anon;grant select,insert,update,delete on storage.objects to authenticated;
 create publication supabase_realtime;`);
  for (const file of (await readdir("supabase/migrations")).sort())
    await db.exec(await readFile("supabase/migrations/" + file, "utf8"));
  for (const [i, id] of ids.entries()) {
    const email = "test" + i + "@example.invalid";
    await db.query("insert into auth.users values ($1)", [id]);
    await db.query("insert into auth.identities values ($1,'google',$2)", [
      id,
      { email, email_verified: true },
    ]);
    if (i < 2)
      await db.query(
        "insert into member_slots(slot,email,role) values ($1,$2,$3)",
        [i + 1, email, i === 0 ? "admin" : "member"],
      );
  }
  return db;
}
export async function as(db, i) {
  await db.exec("reset role");
  await db.query("select set_config('test.uid',$1,false)", [ids[i] || ""]);
  await db.exec(i === null ? "set role anon" : "set role authenticated");
}
