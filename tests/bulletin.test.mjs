import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { database, as } from "./db.mjs";
test("a member publishes and promotes discussions, and another member pins, reads and replies", async () => {
  const db = await database();
  try {
    for (const i of [0, 1]) {
      await as(db, i);
      await db.query("select claim_membership()");
    }
    const id = randomUUID();
    const post = {
      kind: "discussion",
      title: "測試提醒",
      body: "集合時間",
      category: "家庭公告",
      details: { announcementUntil: "2027-03-10" },
    };
    async function save(id, version, payload, operation = "save") {
      return (
        await db.query("select * from write_record($1,$2,$3,$4)", [
          id,
          version,
          payload,
          operation,
        ])
      ).rows[0];
    }
    const direct = await save(randomUUID(), 0, post);
    assert.equal(direct.details.announcementUntil, "2027-03-10");
    const normal = await save(id, 0, { ...post, category: "一般討論" });
    const promoted = await save(id, normal.version, post);
    assert.equal(promoted.id, normal.id);
    assert.equal(promoted.category, "家庭公告");
    await as(db, 0);
    const pinned = await save(id, promoted.version, {}, "pin");
    assert.equal(pinned.pinned, true);
    await db.query("select mark_record($1,'read')", [id]);
    assert.equal(
      Number(
        (await db.query("select announcement_reads($1) as n", [id])).rows[0].n,
      ),
      1,
    );
    const reply = await save(randomUUID(), 0, {
      kind: "comment",
      parent_id: id,
      title: "收到",
      body: "收到",
    });
    assert.equal(reply.parent_id, id);
    await as(db, 2);
    assert.equal(
      (await db.query("select id from records where id=$1", [id])).rows.length,
      0,
    );
    await assert.rejects(save(randomUUID(), 0, post));
  } finally {
    await db.close();
  }
});
