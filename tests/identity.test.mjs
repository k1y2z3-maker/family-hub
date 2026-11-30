import test from "node:test";
import assert from "node:assert/strict";
import { database, as, ids } from "./db.mjs";
test("versioned migrations and member isolation on embedded PostgreSQL", async () => {
  const db = await database();
  try {
    await as(db, null);
    await assert.rejects(db.query("select * from records"));
    await as(db, 2);
    await assert.rejects(db.query("select claim_membership()"));
    assert.equal((await db.query("select * from household")).rows.length, 0);
    for (const i of [0, 1]) {
      await as(db, i);
      await db.query("select claim_membership()");
    }
    assert.equal((await db.query("select * from member_slots")).rows.length, 0);
    await assert.rejects(db.query("update member_slots set role='admin'"));
    assert.equal((await db.query("select * from preferences")).rows.length, 1);
    const {
      rows: [{ r }],
    } = await db.query(
      "select to_jsonb(write_record(gen_random_uuid(),0,$1)) r",
      [{ kind: "discussion", title: "測試", body: "內文" }],
    );
    await as(db, 0);
    await db.query("select write_record($1,1,'{}','pin')", [r.id]);
    await assert.rejects(
      db.query("select write_record($1,1,'{}','pin')", [r.id]),
      /其他家人/,
    );
    await db.query("select set_member(2::smallint,false,'member')");
    await as(db, 1);
    assert.equal((await db.query("select * from records")).rows.length, 0);
    await assert.rejects(db.query("select claim_membership()"));
    assert.ok(ids.length === 3);
  } finally {
    await db.close();
  }
});
