import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { database, as } from "./db.mjs";
test("expanded membership and private collaborative comments", async () => {
  const db = await database();
  try {
    await db.query(
      "insert into member_slots(slot,email,role) values (6,'six@example.invalid','member')",
    );
    await as(db, 0);
    await db.query("select claim_membership()");
    const write = (id, body) =>
      db.query("select write_record($1,0,$2)", [id, body]);
    for (const kind of ["discussion", "task", "event", "trip", "shopping"]) {
      const id = randomUUID();
      await write(id, { kind, title: "範例", start_date: "2027-02-21" });
      await as(db, 2);
      await assert.rejects(
        write(randomUUID(), { kind: "comment", parent_id: id, title: "拒絕" }),
      );
      await as(db, 1);
      await db.query("select claim_membership()");
      await write(randomUUID(), {
        kind: "comment",
        parent_id: id,
        title: "留言",
        body: "隔離驗收",
      });
      await as(db, 0);
    }
    const timings = [];
    for (const before of [true, false]) {
      const start = performance.now();
      for (let i = 0; i < 40; i++) {
        if (before) await db.query("select fh_member()");
        await db.query("select sync_versions()");
      }
      timings.push((performance.now() - start).toFixed(1));
    }
    console.log(
      "40 isolated sync permission checks, baseline / updated (ms)",
      timings.join(" / "),
    );
  } finally {
    await db.close();
  }
});
