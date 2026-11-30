import test from "node:test";
import assert from "node:assert/strict";
import { database, as } from "./db.mjs";
test("polls enforce a named ballot, immutability and server deadline", async () => {
  const db = await database();
  try {
    await as(db, 0);
    await db.query("select claim_membership()");
    const {
      rows: [{ id }],
    } = await db.query("select (write_record(gen_random_uuid(),0,$1)).id", [
      { kind: "discussion", title: "日期" },
    ]);
    const payload = {
      title: "選時間",
      mode: "date",
      options: ["2027-01-01", "2027-01-02"],
      changeable: false,
    };
    await db.query("select define_poll($1,$2)", [id, payload]);
    const pid = (await db.query("select id from polls")).rows[0].id;
    await assert.rejects(
      db.query("select cast_vote($1,array[0,0])", [pid]),
      /選擇無效/,
    );
    await db.query("select cast_vote($1,array[0])", [pid]);
    await assert.rejects(
      db.query("select cast_vote($1,array[1])", [pid]),
      /限提交一次/,
    );
    await assert.rejects(
      db.query("select define_poll($1,$2)", [id, payload]),
      /已有選票/,
    );
    await db.exec(
      "reset role;update polls set deadline=now()-interval '1 minute'",
    );
    await as(db, 1);
    await db.query("select claim_membership()");
    await assert.rejects(
      db.query("select cast_vote($1,array[0])", [pid]),
      /已截止/,
    );
  } finally {
    await db.close();
  }
});
