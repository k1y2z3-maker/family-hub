import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { database, as, ids } from "./db.mjs";
test("publish rollback, private drafts, access signals and search-visible records", async () => {
  const db = await database();
  try {
    for (const i of [0, 1]) {
      await as(db, i);
      await db.query("select claim_membership()");
    }
    const id = randomUUID(),
      payload = { kind: "discussion", title: "隔離測試", body: "test" },
      poll = { title: "日期", mode: "single", options: ["a", "b"] };
    await assert.rejects(
      db.query("select publish_discussion($1,$2,$3)", [
        id,
        payload,
        { ...poll, options: ["a"] },
      ]),
    );
    assert.equal((await db.query("select * from records")).rows.length, 0);
    await db.query("select publish_discussion($1,$2,$3)", [id, payload, poll]);
    await db.query("insert into drafts values ($1,$2,$3)", [
      ids[1],
      "post",
      {},
    ]);
    await as(db, 0);
    assert.equal((await db.query("select * from drafts")).rows.length, 0);
    await db.query("select set_member(2::smallint,false,'member')");
    assert.equal(
      (await db.query("select * from membership_changes")).rows.length,
      0,
    );
    assert.equal((await db.query("select * from admin_log")).rows.length, 1);
    await as(db, 1);
    assert.equal(
      (await db.query("select * from membership_changes")).rows.length,
      1,
    );
    assert.equal(
      (await db.query("select * from record_index()")).rows.length,
      0,
    );
    assert.equal((await db.query("select * from drafts")).rows.length, 0);
    await assert.rejects(db.query("select system_health()"));
  } finally {
    await db.close();
  }
});
