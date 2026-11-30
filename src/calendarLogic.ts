import type { Entry, Poll } from "./types";
export function shift(day: string, days: number) {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function occurs(r: Entry, day: string) {
  const start = r.start_date;
  if (!start || day < start) return false;
  const until = String(r.details.until || "");
  const recurring =
    ["每週", "每月", "每年"].includes(String(r.details.repeat)) ||
    ["生日", "週年紀念日"].includes(String(r.details.type));
  if (!recurring) return day <= (r.end_date || start);
  const span = Math.max(
    0,
    Math.round(
      (Date.parse(r.end_date || start) - Date.parse(start)) / 86400000,
    ),
  );
  const step = Math.max(1, Number(r.details.interval) || 1);
  const [y, m, d] = start.split("-").map(Number);
  const mode = ["生日", "週年紀念日"].includes(String(r.details.type))
    ? "每年"
    : r.details.repeat;
  const low = shift(day, -Math.min(span, 3660));
  for (
    let candidate = day;
    candidate >= low && candidate >= start;
    candidate = shift(candidate, -1)
  ) {
    if (until && candidate > until) continue;
    const [cy, cm, cd] = candidate.split("-").map(Number);
    if (
      mode === "每週" &&
      ((Date.parse(candidate) - Date.parse(start)) / 86400000) % (7 * step) ===
        0
    )
      return true;
    if (mode === "每月" && cd === d && ((cy - y) * 12 + cm - m) % step === 0)
      return true;
    if (mode === "每年" && cm === m && cd === d && (cy - y) % step === 0)
      return true;
  }
  return false;
}
export interface Occurrence {
  id: string;
  title: string;
  kind: string;
  time: string;
}
export function onDay(rows: Entry[], polls: Poll[], day: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (const r of rows) {
    if (
      (r.kind === "event" &&
        occurs(r, day) &&
        !rows.some(
          (e) =>
            e.kind === "exception" &&
            e.parent_id === r.id &&
            e.details.original === day,
        )) ||
      (r.kind === "exception" && occurs(r, day)) ||
      (r.kind === "trip" &&
        ["已確認", "旅遊中", "已結束"].includes(r.status) &&
        r.start_date &&
        day >= r.start_date &&
        day <= (r.end_date || r.start_date)) ||
      (r.kind === "task" && !r.completed_at && r.start_date === day)
    ) {
      out.push({
        id: r.id,
        title: r.title,
        kind: String(r.details.type || r.kind),
        time: String(r.details.startTime || "全天"),
      });
    }
  }
  for (const p of polls) {
    if (
      p.deadline &&
      rows.some((r) => r.id === p.record_id) &&
      new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei" }).format(
        new Date(p.deadline),
      ) === day
    )
      out.push({
        id: p.record_id,
        title: p.title,
        kind: "投票截止",
        time: "截止",
      });
  }
  return out.sort((a, b) => a.time.localeCompare(b.time));
}
