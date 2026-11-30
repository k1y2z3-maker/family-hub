import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { database, as, ids } from "./db.mjs";
test("linked shopping, editable history, safe copies, media policies and transactional restore", async () => {
  const db = await database();
  const record = async (p) =>
    (await db.query("select (write_record($1,0,$2)).id", [randomUUID(), p]))
      .rows[0].id;
  try {
    await as(db, 0);
    await db.query("select claim_membership()");
    await as(db, 1);
    await db.query("select claim_membership()");
    const trip = await record({
      kind: "trip",
      title: "隔離測試",
      start_date: "2027-06-01",
      details: { booking: "placeholder" },
    });
    const list = await record({ kind: "list", title: "行李", parent_id: trip });
    await record({ kind: "stay", title: "已訂房", parent_id: trip });
    const item = await record({ kind: "item", title: "水瓶", parent_id: list });
    await db.query("select write_record($1,1,'{}','complete')", [item]);
    const copy = (await db.query("select clone_plan($1,true,true) id", [trip]))
      .rows[0].id;
    const rows = (await db.query("select * from records")).rows;
    assert.equal(rows.find((r) => r.id === copy).start_date, null);
    assert.equal(
      rows.filter((r) => r.parent_id === copy && r.kind === "stay").length,
      0,
    );
    const newList = rows.find((r) => r.parent_id === copy && r.kind === "list");
    assert.equal(
      rows.find((r) => r.parent_id === newList.id).completed_at,
      null,
    );
    const d = await record({ kind: "discussion", title: "測試文章" });
    const key = (
      await db.query("select reserve_image($1,'content','webp') k", [d])
    ).rows[0].k;
    await db.query(
      "insert into storage.objects(bucket_id,name,metadata) values('family-images',$1,$2)",
      [key, { size: 400 }],
    );
    await db.query("select finish_image($1)", [key]);
    await as(db, 2);
    assert.equal(
      (await db.query("select * from storage.objects")).rows.length,
      0,
    );
    await as(db, 1);
    await assert.rejects(db.query("select export_family()"));
    await db.query("select mark_record($1,$2)", [d, "bookmark"]);
    await as(db, 0);
    assert.equal((await db.query("select * from marks")).rows.length, 0);
    const backup = (await db.query("select export_family() b")).rows[0].b;
    assert.equal(backup.tables.marks, undefined);
    await db.query("select write_record($1,1,'{}','delete')", [d]);
    await assert.rejects(db.query("select purge_record($1)", [d]), /30 天/);
    await db.exec("reset role");
    await db.query("update records set deleted_at=now()-interval '31 days' where id=$1", [d]);
    await as(db, 0);
    await db.query("select purge_record($1)", [d]);
    let preview = (
      await db.query("select restore_family($1,false) r", [backup])
    ).rows[0].r;
    assert.equal(preview.new_records, 1);
    assert.equal(
      (await db.query("select * from records where id=$1", [d])).rows.length,
      0,
    );
    await db.query("select restore_family($1,true)", [backup]);
    assert.equal(
      (await db.query("select * from records where id=$1", [d])).rows.length,
      1,
    );
    assert.equal(
      (await db.query("select restore_family($1,true) r", [backup])).rows[0].r
        .new_records,
      0,
    );
    const bad = structuredClone(backup);
    bad.tables.records.push({
      ...bad.tables.records[0],
      id: randomUUID(),
      parent_id: randomUUID(),
    });
    await assert.rejects(db.query("select restore_family($1,false)", [bad]));
    assert.ok(ids);
  } finally {
    await db.close();
  }
});
