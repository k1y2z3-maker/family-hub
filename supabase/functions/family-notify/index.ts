import { createClient } from "npm:@supabase/supabase-js@2.89.0";
import webpush from "npm:web-push@3.6.7";
import { timingSafeEqual } from "node:crypto";
const enc = new TextEncoder();
const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
async function call(name: string, args = {}) {
  const { data, error } = await admin.rpc(name, args);
  if (error) throw Error(name + " failed");
  return data;
}
Deno.serve(async (req) => {
  const expected = enc.encode(Deno.env.get("FAMILY_CRON_TOKEN") || ""),
    got = enc.encode(req.headers.get("x-family-cron") || "");
  if (
    req.method !== "POST" ||
    expected.length < 32 ||
    got.length !== expected.length ||
    !timingSafeEqual(expected, got)
  )
    return new Response("Forbidden", { status: 403 });
  try {
    await call("family_maintenance");
    const publicKey = Deno.env.get("VAPID_PUBLIC_KEY"),
      privateKey = Deno.env.get("VAPID_PRIVATE_KEY"),
      subject = Deno.env.get("VAPID_SUBJECT");
    let delivered = 0;
    if (publicKey && privateKey && subject) {
      webpush.setVapidDetails(subject, publicKey, privateKey);
      const jobs = await call("lease_push");
      for (const job of jobs) {
        try {
          await webpush.sendNotification(
            job.sub,
            JSON.stringify({ id: job.rid }),
            { TTL: 3600, timeout: 4500 },
          );
          await call("finish_push", {
            nid: job.nid,
            address: job.address,
            result: "sent",
          });
          delivered++;
        } catch (err) {
          if (
            [404, 410].includes(
              Number((err as { statusCode?: number }).statusCode),
            )
          )
            await call("finish_push", {
              nid: job.nid,
              address: job.address,
              result: "gone",
            });
        }
      }
    }
    const unused = await call("unused_images");
    if (unused.length) {
      const { error } = await admin.storage
        .from("family-images")
        .remove(unused.map((x: { path: string }) => x.path));
      if (error) throw Error("cleanup failed");
      await call("finished_image_gc", {
        paths: unused.map((x: { path: string }) => x.path),
      });
    }
    return Response.json({
      delivered,
      push_configured: !!(publicKey && privateKey && subject),
      unused: unused.length,
    });
  } catch {
    return Response.json(
      { error: "維護工作未完成，請檢查資料庫與排程設定。" },
      { status: 500 },
    );
  }
});
