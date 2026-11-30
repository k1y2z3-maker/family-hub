import { useEffect, useRef, useState } from "react";
import { BellRing, ChevronRight, Plus, Sun } from "lucide-react";
import { useHub } from "./context";
import { base, sb, stamp, today } from "./client";
import { pref } from "./data";
import { live, path, dayGap, type Kind, labels } from "./types";
import { occurs, shift } from "./calendarLogic";
import { Avatar, Card, Empty, Rows, Symbol } from "./components";
import { Photo } from "./media";
export const blocks = [
  "重要公告",
  "未讀摘要",
  "最新討論",
  "家庭待辦",
  "我的待辦",
  "近期活動",
  "下次旅行",
  "重要日期",
  "採買摘要",
  "最近家庭動態",
  "投票提醒",
];
export const blockOrder = (saved?: string[]) => [
  ...new Set([...(saved || []), ...blocks]),
];
export const quickDefault = ["trip", "collection"];
export default function Dashboard() {
  const { data, me, edit } = useHub(),
    rows = live(data.rows),
    d = today(),
    last = useRef(data.prefs.lastVisit || new Date(0).toISOString()),
    discussions = rows
      .filter((r) => r.kind === "discussion")
      .sort((a, b) => b.activity_at.localeCompare(a.activity_at)),
    tasks = rows.filter((r) => r.kind === "task" && !r.completed_at),
    shopping = rows.filter((r) => r.kind === "shopping" && !r.completed_at),
    trip = rows
      .filter((r) => r.kind === "trip" && r.start_date && r.start_date >= d)
      .sort((a, b) => a.start_date!.localeCompare(b.start_date!))[0],
    pollIds = new Set(
      data.polls
        .filter(
          (p) =>
            !data.votes.some((v) => v.poll_id === p.id && v.owner === me.id) &&
            (!p.deadline || Date.parse(p.deadline) > Date.now()),
        )
        .map((p) => p.record_id),
    );
  useEffect(() => {
    if (navigator.onLine)
      pref(me.id, { lastVisit: new Date().toISOString() }).catch(() => {});
  }, []);
  const upcoming = rows
    .filter((r) => r.kind === "event" || r.kind === "exception")
    .map((r) => {
      for (let offset = 0; offset <= 366; offset++) {
        const date = shift(d, offset);
        if (
          occurs(r, date) &&
          !rows.some(
            (x) =>
              x.kind === "exception" &&
              x.parent_id === r.id &&
              x.details.original === date,
          )
        )
          return { ...r, start_date: date };
      }
      return null;
    })
    .filter((r): r is NonNullable<typeof r> => !!r)
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
  const important = upcoming.find((r) =>
    ["生日", "週年紀念日", "重要日期"].includes(String(r.details.type)),
  );
  const [edits, setEdits] = useState<
    { record_id: string; actor: string; at: string }[]
  >([]);
  const newestEdit = rows.reduce(
    (v, r) => (r.updated_at > v ? r.updated_at : v),
    "",
  );
  useEffect(() => {
    if (!navigator.onLine || data.prefs.hidden?.includes("最近家庭動態"))
      return;
    let active = true;
    sb.from("revisions")
      .select("record_id,actor,at")
      .eq("action", "save")
      .order("id", { ascending: false })
      .limit(8)
      .then(({ data }) => {
        if (active && data) setEdits(data);
      });
    return () => {
      active = false;
    };
  }, [newestEdit, data.prefs.hidden]);
  const sections: Record<string, React.ReactNode> = {
    採買摘要: shopping.length > 0 && (
      <Card title={"待購清單 · " + shopping.length} to="shopping">
        <Rows rows={shopping.slice(0, 2)} />
      </Card>
    ),
    最近家庭動態: (
      <Card title="最近家庭動態">
        {rows
          .flatMap((r) => [
            {
              r,
              actor: r.created_by,
              time: r.created_at,
              action: r.kind === "comment" ? "留言" : "新增" + labels[r.kind],
            },
            ...(r.completed_at && r.completed_by
              ? [
                  {
                    r,
                    actor: r.completed_by,
                    time: r.completed_at,
                    action: "完成" + labels[r.kind],
                  },
                ]
              : []),
          ])
          .concat(
            edits.flatMap((e) => {
              const r = rows.find((r) => r.id === e.record_id);
              return r
                ? [
                    {
                      r,
                      actor: e.actor,
                      time: e.at,
                      action: "更新" + labels[r.kind],
                    },
                  ]
                : [];
            }),
          )
          .sort((a, b) => b.time.localeCompare(a.time))
          .slice(0, 5)
          .map((e) => {
            const member = data.members.find((m) => m.id === e.actor);
            return (
              <button
                className="row"
                key={e.r.id + e.action + e.time}
                onClick={() =>
                  path(
                    "item/" + (e.r.kind === "comment" ? e.r.parent_id : e.r.id),
                  )
                }
              >
                <Avatar member={member} />
                <span className="row-body">
                  <strong>
                    {member?.nickname} · {e.action}
                  </strong>
                  <small>
                    {e.r.title} · {stamp(e.time)}
                  </small>
                </span>
                <ChevronRight size={16} />
              </button>
            );
          })}
      </Card>
    ),
    最新討論: (
      <Card title="最新家庭討論" to="forum">
        {discussions.length ? (
          <Rows rows={discussions.slice(0, 4)} />
        ) : (
          <Empty
            action={
              <button
                className="text-btn"
                onClick={() => edit({ kind: "discussion" })}
              >
                發起第一篇討論
              </button>
            }
          >
            和家人開啟一個新話題
          </Empty>
        )}
      </Card>
    ),
    重要公告: discussions.some((r) => r.category === "家庭公告") && (
      <button
        className="announcement"
        onClick={() =>
          path("item/" + discussions.find((r) => r.category === "家庭公告")!.id)
        }
      >
        <BellRing />
        <span>
          <small>家庭公告</small>
          <strong>
            {discussions.find((r) => r.category === "家庭公告")!.title}
          </strong>
        </span>
        <ChevronRight />
      </button>
    ),
    家庭待辦: (
      <Card title="家庭待辦" to="tasks">
        <Rows rows={tasks.slice(0, 4)} check />
      </Card>
    ),
    我的待辦: tasks.some((r) => r.details.assignees?.includes(me.id)) && (
      <Card title="指派給我">
        <Rows
          check
          rows={tasks.filter((r) => r.details.assignees?.includes(me.id))}
        />
      </Card>
    ),
    近期活動: upcoming.length > 0 && (
      <Card title="近期活動" to="calendar">
        <Rows rows={upcoming.slice(0, 3)} />
      </Card>
    ),
    下次旅行: trip && (
      <Card title="下一次家庭旅行" to={"item/" + trip.id}>
        <h3>{trip.title}</h3>
        <p>距離出發 {dayGap(trip.start_date!, d)} 天</p>
        <small>
          準備事項{" "}
          {
            rows.filter(
              (r) =>
                r.parent_id === trip.id && r.kind === "task" && r.completed_at,
            ).length
          }{" "}
          /{" "}
          {
            rows.filter((r) => r.parent_id === trip.id && r.kind === "task")
              .length
          }
        </small>
      </Card>
    ),
    重要日期: important && (
      <Card title="下一個重要日期">
        <Rows rows={[important]} />
        <small>還有 {dayGap(important.start_date, d)} 天</small>
      </Card>
    ),
    投票提醒: pollIds.size > 0 && (
      <Card title="等待你參與的投票">
        <Rows rows={discussions.filter((r) => pollIds.has(r.id))} />
      </Card>
    ),
    未讀摘要: rows.some(
      (r) => r.created_at > last.current && r.created_by !== me.id,
    ) && (
      <Card title="上次查看後">
        <div className="chips">
          {(["discussion", "comment", "event", "task"] as Kind[]).map((k) => {
            const n = rows.filter(
              (r) =>
                r.kind === k &&
                r.created_at > last.current &&
                r.created_by !== me.id &&
                (k !== "task" || r.details.assignees?.includes(me.id)),
            ).length;
            return (
              n > 0 && (
                <span key={k}>
                  {labels[k]} {n}
                </span>
              )
            );
          })}
        </div>
      </Card>
    ),
  };
  return (
    <>
      <section className="hero">
        {data.home.cover ? (
          <Photo name={data.home.cover} />
        ) : (
          <img alt="" src={base + "art/neighborhood.webp"} />
        )}
        <div>
          <small>
            <Sun size={15} /> {d.replaceAll("-", "/")} ·{" "}
            {new Intl.DateTimeFormat("zh-TW", {
              weekday: "long",
              timeZone: "Asia/Taipei",
            }).format(new Date())}
          </small>
          <h1>{data.home.name}</h1>
          <p className="welcome">
            <Avatar member={me} />
            {me.nickname}，歡迎回家。
          </p>
          <div className="family-faces" aria-label="家庭成員">
            {data.members
              .filter((m) => m.active)
              .map((m) => (
                <Avatar key={m.id} member={m} />
              ))}
          </div>
        </div>
      </section>
      <div className="quickbar">
        {((data.prefs.shortcuts || quickDefault) as Kind[]).map((k) => (
          <button
            key={k}
            onClick={() =>
              path(
                (
                  {
                    discussion: "forum",
                    shopping: "tasks",
                    event: "calendar",
                    trip: "trips",
                    task: "tasks",
                    list: "lists",
                    collection: "collections",
                  } as Record<string, string>
                )[k],
              )
            }
          >
            <Symbol kind={k} />
            <div>
              <strong>
                {k === "discussion"
                  ? "家庭討論"
                  : k === "shopping"
                    ? "家庭待辦"
                    : labels[k]}
              </strong>
              <small>
                {k === "shopping"
                  ? shopping.length + " 件待購"
                  : k === "discussion"
                    ? discussions.length + " 篇討論"
                    : k === "trip"
                      ? rows.filter((r) => r.kind === "trip").length + " 個專案"
                      : "查看安排"}
              </small>
            </div>
            <ChevronRight size={15} />
          </button>
        ))}
      </div>
      <div className="section-label">
        <h2>家庭近況</h2>
        <button className="text-btn" onClick={() => path("settings")}>
          自訂首頁
        </button>
      </div>
      <div className="dashboard-grid">
        {blockOrder(data.prefs.blocks)
          .filter(
            (s) =>
              !(data.prefs.hidden || ["投票提醒"]).includes(s) && sections[s],
          )
          .map((s) => (
            <div key={s}>{sections[s]}</div>
          ))}
      </div>
    </>
  );
}
