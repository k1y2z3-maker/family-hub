import test from "node:test";
import assert from "node:assert/strict";
import { database, as, ids } from "./db.mjs";
test("reminders dedupe, overnight quiet hours, inactive device exclusion", async () => {
  const db = await database();
  try {
    for (const i of [0, 1]) {
      await as(db, i);
      await db.query("select claim_membership()");
    }
    const address = "https://web.push.apple.com/test-endpoint";
    await db.query("select register_push($1)", [
      {
        endpoint: address,
        keys: { auth: "a".repeat(22), p256dh: "b".repeat(87) },
      },
    ]);
    await as(db, 0);
    await db.query(
      "select write_record(gen_random_uuid(),0,$1||jsonb_build_object('start_date',(now() at time zone 'Asia/Taipei')::date))",
      [
        JSON.stringify({
          kind: "task",
          title: "隔離任務",
          details: { assignees: [ids[1]] },
        }),
      ],
    );
    await db.exec(
      "reset role;set role service_role;select family_maintenance();select family_maintenance()",
    );
    await as(db, 1);
    assert.equal(
      (await db.query("select * from notifications where kind='到期'")).rows
        .length,
      1,
    );
    await db.exec("reset role");
    assert.equal(
      (
        await db.query(
          "select fh_private.quiet($1,'01:00') yes,fh_private.quiet($1,'12:00') no",
          [{ quietStart: "22:00", quietEnd: "07:00" }],
        )
      ).rows[0].yes,
      true,
    );
    const leased = (await db.query("select * from lease_push()")).rows;
    assert.ok(leased.length >= 1);
    assert.equal((await db.query("select * from lease_push()")).rows.length, 0);
    await db.exec(
      "update member_slots set active=false where slot=2;update fh_private.deliveries set lease_until=null",
    );
    assert.equal((await db.query("select * from lease_push()")).rows.length, 0);
  } finally {
    await db.close();
  }
});
