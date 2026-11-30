import { rpc, sb } from "./client";
import type { Entry, Input, Snapshot } from "./types";
export async function table<T>(
  name: string,
  order: string,
  filter?: [string, string],
) {
  const all: T[] = [];
  for (let offset = 0; ; offset += 500) {
    let q = sb.from(name).select("*").order(order);
    const secondary: Record<string, string[]> = {
      marks: ["kind", "owner"],
      responses: ["kind", "owner"],
      votes: ["owner"],
      categories: ["id"],
    };
    for (const field of secondary[name] || []) q = q.order(field);
    if (filter) q = q.eq(...filter);
    const { data, error } = await q.range(offset, offset + 499);
    if (error) throw Error(error.message);
    all.push(...(data as T[]));
    if (data.length < 500) return all;
  }
}
async function refreshRows(previous: Entry[] | undefined) {
  if (!previous) return table<Entry>("records", "id");
  const rows = new Map(previous.map((r) => [r.id, r])),
    live = new Set<string>(),
    changed: string[] = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = await sb
      .rpc("record_index")
      .range(start, start + 499);
    if (error) throw error;
    for (const r of data) {
      live.add(r.id);
      const old = rows.get(r.id);
      if (
        !old ||
        old.version !== r.version ||
        old.activity_at !== r.activity_at
      )
        changed.push(r.id);
    }
    if (data.length < 500) break;
  }
  for (const id of rows.keys()) if (!live.has(id)) rows.delete(id);
  for (let i = 0; i < changed.length; i += 60) {
    const { data, error } = await sb
      .from("records")
      .select("*")
      .in("id", changed.slice(i, i + 60));
    if (error) throw error;
    for (const r of data) rows.set(r.id, r as Entry);
  }
  return [...rows.values()];
}
type Clocks = Record<string, number>;
export async function snapshot(
  user: string,
  previous?: Snapshot,
  clocks: Clocks = {},
) {
  const versions = await rpc<Clocks | null>("sync_versions");
  if (!versions) throw Error("家庭權限已失效");
  const changed = (...keys: string[]) =>
    !previous || keys.some((k) => versions[k] !== clocks[k]);
  async function one(name: string) {
    const { data, error } = await sb.from(name).select("*").single();
    if (error) throw error;
    return data;
  }
  async function many<K extends keyof Snapshot>(
    key: K,
    name: string,
    order: string,
  ) {
    return changed(name)
      ? ((await table(name, order)) as Snapshot[K])
      : previous![key];
  }
  const [
    rows,
    members,
    marks,
    categories,
    home,
    prefs,
    polls,
    votes,
    responses,
    notices,
    images,
  ] = await Promise.all([
    changed("records") ? refreshRows(previous?.rows) : previous!.rows,
    changed("members", "member_slots")
      ? rpc<Snapshot["members"]>("family_members")
      : previous!.members,
    many("marks", "marks", "record_id"),
    many("categories", "categories", "position"),
    changed("household") ? one("household") : previous!.home,
    changed("preferences")
      ? one("preferences").then((r) => r.value)
      : previous!.prefs,
    many("polls", "polls", "id"),
    many("votes", "votes", "poll_id"),
    many("responses", "responses", "record_id"),
    many("notices", "notifications", "id"),
    many("images", "attachments", "id"),
  ]);
  void user;
  const data: Snapshot = {
    rows,
    members,
    marks,
    categories,
    home,
    prefs,
    polls,
    votes,
    responses,
    notices,
    images,
  };
  return { data, versions };
}
export function offlineCopy(s: Snapshot): Snapshot {
  const rows = [...s.rows]
    .filter(
      (r) =>
        !r.deleted_at &&
        !r.archived_at &&
        !["stay", "transport"].includes(r.kind),
    )
    .sort((a, b) => b.activity_at.localeCompare(a.activity_at))
    .slice(0, 200);
  const ids = new Set(rows.map((r) => r.id));
  return {
    ...s,
    rows: rows.filter((r) => !r.parent_id || ids.has(r.parent_id)),
    marks: s.marks.filter((m) => ids.has(m.record_id)),
    notices: s.notices.slice(-50),
    images: [],
    responses: s.responses.filter((r) => ids.has(r.record_id)),
    polls: s.polls.filter((p) => ids.has(p.record_id)),
    votes: s.votes.filter((v) =>
      s.polls.some((p) => p.id === v.poll_id && ids.has(p.record_id)),
    ),
  };
}
export async function write(r: Input, expected = 0, operation = "save") {
  return rpc<Entry>("write_record", {
    rid: r.id || crypto.randomUUID(),
    expected,
    payload: r,
    operation,
  });
}
export async function checked(
  p: PromiseLike<{ error: { message: string } | null }>,
) {
  const { error } = await p;
  if (error) throw Error(error.message);
}
export async function pref(owner: string, patch: Record<string, unknown>) {
  await rpc("save_preferences", { patch });
  void owner;
}
