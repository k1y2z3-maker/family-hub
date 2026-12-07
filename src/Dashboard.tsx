import { useEffect, useRef, useState } from "react";
import {
  Megaphone,
  CalendarDays,
  ListChecks,
  MessageCircle,
  ShoppingBasket,
  Activity,
  ChevronRight,
  Pin,
  Plus,
  Sun,
} from "lucide-react";
import { useHub } from "./context";
import { base, sb, stamp, today } from "./client";
import { pref } from "./data";
import { live, path, dayGap, type Kind, labels } from "./types";
import { occurs, shift } from "./calendarLogic";
import { Avatar, Card, Empty, Rows, Symbol } from "./components";
import { Photo } from "./media";
export const blocks = [
  "重要公告",
  "近期活動",
  "家庭待辦",
  "最新討論",
  "採買摘要",
  "最近家庭動態",
  "未讀摘要",
  "我的待辦",
  "下次旅行",
  "重要日期",
  "投票提醒",
];
export const blockOrder = (saved?: string[]) => [
  ...new Set([...(saved || []), ...blocks]),
];
export const defaultHidden = [
  "未讀摘要",
  "我的待辦",
  "下次旅行",
  "重要日期",
  "投票提醒",
];
export const quickDefault = ["trip"];
export default function Dashboard() {
  const { data, me, edit } = useHub(),
    rows = live(data.rows),
    d = today(),
    last = useRef(data.prefs.lastVisit || new Date(0).toISOString()),
    reads = new Map(
      data.marks
        .filter((m) => m.kind === "read" && m.owner === me.id)
        .map((m) => [m.record_id, m.at]),
    ),
    unread = (r: (typeof rows)[number]) =>
      (reads.get(r.id) || "") < r.activity_at,
    newReplies = new Set(
      rows
        .filter(
          (r) =>
            r.kind === "comment" &&
            r.parent_id &&
            r.created_at > (reads.get(r.parent_id) || ""),
        )
        .map((r) => r.parent_id),
    ),
    discussions = rows
      .filter((r) => r.kind === "discussion")
      .sort(
        (a, b) =>
          Number(unread(b)) - Number(unread(a)) ||
          Number(newReplies.has(b.id)) - Number(newReplies.has(a.id)) ||
          b.activity_at.localeCompare(a.activity_at),
      ),
    ordinaryDiscussions = discussions.filter((r) => r.category !== "家庭公告"),
    tasks = rows
      .filter((r) => r.kind === "task" && !r.completed_at)
      .sort((a, b) =>
        (a.start_date || "9999").localeCompare(b.start_date || "9999"),
      ),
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
    .sort(
      (a, b) =>
        a.start_date.localeCompare(b.start_date) ||
        String(a.details.startTime || "").localeCompare(
          String(b.details.startTime || ""),
        ),
    );
  const completedTasks = rows.filter(r => r.kind === "task" && !!r.completed_at).length;
  const totalTasks = tasks.length + completedTasks;
  const unreadDiscussions = ordinaryDiscussions.filter(unread).length;
  const weekEvents = upcoming.filter(r => dayGap(r.start_date, d) <= 6).length;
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
  const [activityLimit, setActivityLimit] = useState(3);
  const announcements = discussions
    .filter(
      (r) =>
        r.category === "家庭公告" &&
        (!r.details.announcementUntil ||
          String(r.details.announcementUntil) >= d),
    )
    .sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        b.created_at.localeCompare(a.created_at),
    )
    .slice(0, 3);
  const hidden: string[] =
    data.prefs.hidden || (data.prefs.blocks ? ["投票提醒"] : defaultHidden);
  const order = blockOrder(data.prefs.blocks);
  const boardFirst = order.filter((s) => !hidden.includes(s))[0] === "重要公告";
  const activity = rows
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
    .sort((a, b) => b.time.localeCompare(a.time));
  const sections: Record<string, React.ReactNode> = {
    採買摘要: (
      <Card
        icon={<ShoppingBasket size={18} />}
        title="待購清單"
        to="shopping"
      >
        <div className="home-metric"><b>{shopping.length}</b><small>項待購</small></div>
        {shopping.length ? <Rows rows={shopping.slice(0, 2)} /> : <small>目前沒有待購項目</small>}
      </Card>
    ),
    最近家庭動態: (
      <details className="panel activity-feed">
        <summary>
          <Activity size={18} />
          最近家庭動態
        </summary>
        {activity.slice(0, activityLimit).map((e) => {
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
        {activity.length > activityLimit && (
          <button
            className="text-btn"
            onClick={() => setActivityLimit((n) => n + 12)}
          >
            查看更多
          </button>
        )}
      </details>
    ),
    最新討論: (
      <Card icon={<MessageCircle size={18} />} title="最新家庭討論" to="forum">
        <div className="home-metric"><b>{unreadDiscussions}</b><small>篇未讀</small></div>
        {ordinaryDiscussions.length ? (
          <Rows rows={ordinaryDiscussions.slice(0, 3)} />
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
    重要公告: (
      <section className="panel bulletin">
        <header>
          <h2>
            <Megaphone size={18} />
            家庭公布欄
          </h2>
          <button
            className="text-btn"
            onClick={() =>
              edit({ kind: "discussion", seed: { category: "家庭公告" } })
            }
          >
            <Plus size={16} />
            發布公告
          </button>
        </header>
        {announcements.map((r) => {
          const author = data.members.find((m) => m.id === r.created_by);
          return (
            <button
              className="row"
              key={r.id}
              onClick={() => path("item/" + r.id)}
            >
              <Avatar member={author} />
              <span className="row-body">
                <strong>
                  {r.pinned && <Pin size={14} />} {r.title}
                </strong>
                <span className="board-summary">{r.body}</span>
                <small className="board-meta">
                  {author?.nickname} · {new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", year: "numeric", month: "numeric", day: "numeric" }).format(new Date(r.created_at))}
                </small>
              </span>
              <ChevronRight size={16} />
            </button>
          );
        })}
      </section>
    ),
    家庭待辦: (
      <Card icon={<ListChecks size={18} />} title="家庭待辦" to="tasks">
        <div className="home-metric"><b>{tasks.length}</b><small>項未完成</small></div>
        {tasks.length ? <Rows rows={tasks.slice(0, 3)} check /> : <small>目前沒有未完成待辦</small>}
        {totalTasks > 0 && <div className="home-progress"><progress aria-label="家庭待辦完成比例" max={totalTasks} value={completedTasks} /><small>已完成 {completedTasks} / {totalTasks} 項</small></div>}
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
    近期活動: (
      <Card icon={<CalendarDays size={18} />} title="近期活動" to="calendar">
        <div className="home-metric"><b>{weekEvents}</b><small>未來 7 天</small></div>
        {!upcoming.length && <small>目前沒有近期活動</small>}
        {upcoming.slice(0, 3).map((r) => {
          const date = r.start_date,
            gap = dayGap(date, d),
            weekday = new Intl.DateTimeFormat("zh-TW", {
              weekday: "long",
              timeZone: "Asia/Taipei",
            }).format(new Date(date + "T12:00:00Z"));
          return (
            <button
              className="row"
              key={r.id}
              onClick={() => path("item/" + r.id)}
            >
              <time dateTime={date} className="date-tile">
                <small>{Number(date.slice(5, 7))}月</small>
                <b>{Number(date.slice(8))}</b>
              </time>
              <span className="row-body">
                <strong>{r.title}</strong>
                <small>
                  {[
                    weekday,
                    r.details.startTime,
                    gap === 0
                      ? "今天"
                      : gap === 1
                        ? "明天"
                        : "還有 " + gap + " 天",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
              <ChevronRight size={16} />
            </button>
          );
        })}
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
          <p className="welcome">
            <Avatar member={me} />
            {me.nickname}，歡迎回家。
          </p>
        </div>
      </section>
      {boardFirst && sections["重要公告"]}
      <div className="quickbar">
        {((data.prefs.shortcuts || quickDefault) as Kind[]).filter(k => k !== "collection").map((k) => (
          <button
            key={k}
            className={k === "trip" ? "trip-shortcut" : undefined}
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
        {order
          .filter(
            (s) =>
              !hidden.includes(s) &&
              !(boardFirst && s === "重要公告") &&
              sections[s],
          )
          .map((s) => (
            <div key={s} data-home-block={s} className={["重要公告", "最近家庭動態"].includes(s) ? "dashboard-wide" : "dashboard-compact"}>{sections[s]}</div>
          ))}
      </div>
    </>
  );
}
