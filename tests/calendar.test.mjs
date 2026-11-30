import test from "node:test";
import assert from "node:assert/strict";
import { onDay, occurs } from "../src/calendarLogic.ts";
const event = {
  id: "birthday",
  kind: "event",
  title: "生日",
  start_date: "2000-02-29",
  details: { type: "生日" },
};
test("yearly leap day, weekly interval, exceptions and single source calendar", () => {
  assert.ok(occurs(event, "2028-02-29"));
  assert.equal(occurs(event, "2027-02-28"), false);
  const week = {
    ...event,
    start_date: "2026-11-01",
    details: { repeat: "每週", interval: "2", until: "2026-12-01" },
  };
  assert.ok(occurs(week, "2026-11-15"));
  assert.equal(occurs(week, "2026-11-08"), false);
  assert.equal(occurs(week, "2026-12-13"), false);
  const moved = {
    ...event,
    id: "moved",
    kind: "exception",
    parent_id: week.id,
    start_date: "2026-11-16",
    details: { original: "2026-11-15" },
  };
  assert.equal(onDay([week, moved], [], "2026-11-15").length, 0);
  assert.equal(onDay([week, moved], [], "2026-11-16").length, 1);
  const trip = {
    ...week,
    kind: "trip",
    status: "已確認",
    end_date: "2026-11-04",
  };
  assert.equal(onDay([trip], [], "2026-11-03").length, 1);
});
