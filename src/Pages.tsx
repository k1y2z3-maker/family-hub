import { useState } from "react";
import { ArrowRight, Plus, Search } from "lucide-react";
import { useHub } from "./context";
import { base, today, rpc, sb, stamp } from "./client";
import { checked, write } from "./data";
import { live, labels, path, type Kind, type Entry } from "./types";
import { Avatar, Heading, Rows, Card, Empty } from "./components";
import Dashboard from "./Dashboard";
import Calendar from "./Calendar";
import Detail from "./Detail";
import Settings from "./Settings";
import Admin from "./Admin";
import { Photo } from "./media";
const destinations = [
  ["trips", "家庭旅遊"],
  ["collections", "家庭共享收藏庫"],
  ["bookmarks", "個人收藏文章"],
  ["archive", "歷史封存"],
  ["trash", "最近刪除"],
  ["members", "家庭成員"],
  ["search", "全站搜尋"],
  ["settings", "個人設定"],
  ["about", "關於 Family Hub"],
];
const catalog: Record<string, [string, string, Kind?]> = {
  forum: ["家庭討論", "FAMILY FORUM", "discussion"],
  tasks: ["待辦與清單", "FAMILY CHECKLIST", "task"],
  shopping: ["待辦與清單", "FAMILY CHECKLIST", "shopping"],
  lists: ["待辦與清單", "FAMILY CHECKLIST", "list"],
  trips: ["家庭旅遊", "FAMILY TRAVEL", "trip"],
  collections: ["家庭共享收藏庫", "FAMILY COLLECTION", "collection"],
  bookmarks: ["我收藏的文章", "BOOKMARKS"],
  archive: ["歷史封存", "ARCHIVE"],
  trash: ["最近刪除", "RECENTLY DELETED"],
  search: ["全站搜尋", "SEARCH"],
};
export default function Pages({
  route,
  embedded = false,
  sectionTitle,
}: {
  route: string;
  embedded?: boolean;
  sectionTitle?: string;
}) {
  const { data, me, run, edit } = useHub(),
    [page, id] = route.split("/"),
    [q, query] = useState(""),
    [cat, category] = useState(""),
    [state, status] = useState(""),
    [author, member] = useState(""),
    [sort, order] = useState("最近活動"),
    [day, since] = useState(""),
    [kind, filterKind] = useState(""),
    [quick, input] = useState(""),
    [unread, onlyUnread] = useState(false),
    [expanded, setExpanded] = useState(true),
    [searching, showSearch] = useState(false),
    [tools, showTools] = useState(false),
    [busy, setBusy] = useState(false);
  if (!embedded && ["tasks", "shopping", "lists"].includes(page)) {
    const items = live(data.rows);
    return (
      <>
        <Heading title="待辦與清單" />
        {(
          [
            ["tasks", "task", "家庭待辦事項"],
            ["shopping", "shopping", "家庭待購清單"],
            ["lists", "list", "其他家庭共享清單"],
          ] as const
        ).map(([route, kind, title]) => {
          const label =
            title +
            " · " +
            items.filter((r) => r.kind === kind && !r.completed_at).length;
          const content = (
            <Pages key={route} route={route} sectionTitle={label} embedded />
          );
          return kind === "list" ? (
            <details key={route} className="panel">
              <summary>{label}</summary>
              {content}
            </details>
          ) : (
            <section key={route}>{content}</section>
          );
        })}
        <details className="panel">
          <summary>已完成項目</summary>
          <Rows
            rows={items.filter(
              (r) =>
                ["shopping", "task", "list"].includes(r.kind) && r.completed_at,
            )}
          />
          {items
            .filter((r) => r.kind === "shopping" && r.completed_at)
            .map((r) => (
              <button
                className="text-btn"
                key={r.id}
                onClick={() =>
                  run(async () => {
                    await write({
                      kind: "shopping",
                      title: r.title,
                      body: r.body,
                      details: r.details,
                      category: r.category,
                      source_id: r.id,
                    });
                  })
                }
              >
                再次加入 · {r.title}
              </button>
            ))}
        </details>
      </>
    );
  }
  if (page === "home") return <Dashboard />;
  if (page === "calendar") return <Calendar />;
  if (page === "item") return <Detail key={id} id={id} />;
  if (page === "settings") return <Settings />;
  if (page === "admin")
    return me.role === "admin" ? <Admin /> : <Empty>此頁需要管理員權限</Empty>;
  if (page === "more")
    return (
      <>
        <Heading title="更多" eyebrow="FAMILY HUB" />
        <div className="menu-grid">
          {[
            ...destinations,
            ...(me.role === "admin" ? [["admin", "系統管理"]] : []),
          ].map(([r, l]) => (
            <button key={r} onClick={() => path(r)}>
              {l}
              <ArrowRight size={16} />
            </button>
          ))}
        </div>
      </>
    );
  if (page === "about")
    return (
      <>
        <Heading title="關於 Family Hub" />
        <Card title="Family Hub">
          <p>私人家庭論壇與生活協作空間</p>
          <small>版本 1.1.13 · Asia/Taipei</small>
          <nav className="policy-links" aria-label="服務政策">
            <a href={base + "privacy.html"}>隱私權政策</a>
            <a href={base + "terms.html"}>服務條款</a>
          </nav>
        </Card>
      </>
    );
  if (page === "members")
    return (
      <>
        <Heading title="家庭成員" />
        <div className="panel">
          {data.members.map((m) => (
            <div className="row" key={m.id}>
              <span className="avatar" style={{ background: m.color }}>
                {m.avatar ? <Photo name={m.avatar} /> : m.nickname.slice(-1)}
              </span>
              <strong>{m.nickname}</strong>
              <small>
                {m.role === "admin" ? "管理員" : "家庭成員"} ·{" "}
                {m.active ? "已啟用" : "已停用"}
              </small>
            </div>
          ))}
        </div>
      </>
    );
  if (page === "notifications")
    return (
      <>
        <Heading
          title="通知中心"
          action={
            <button
              onClick={() =>
                run(() =>
                  checked(
                    sb
                      .from("notifications")
                      .update({ seen: true })
                      .eq("owner", me.id)
                      .eq("seen", false),
                  ),
                )
              }
            >
              全部標記已讀
            </button>
          }
        />
        <div className="panel">
          {data.notices.length ? (
            [...data.notices]
              .sort((a, b) => b.at.localeCompare(a.at))
              .map((n) => (
                <button
                  className="notice-row"
                  key={n.id}
                  onClick={() =>
                    run(async () => {
                      await checked(
                        sb
                          .from("notifications")
                          .update({ seen: true })
                          .eq("id", n.id),
                      );
                      if (
                        n.record_id &&
                        live(data.rows).some((r) => r.id === n.record_id)
                      )
                        path("item/" + n.record_id);
                      else throw Error("相關內容已移除或封存");
                    })
                  }
                >
                  {[
                    "提及",
                    "回覆",
                    "新留言",
                    "公告",
                    "新討論",
                    "活動",
                  ].includes(n.kind) &&
                    (() => {
                      const source = data.rows.find(
                        (r) => r.id === n.dedupe?.split(":")[0],
                      );
                      const actor = data.members.find(
                        (m) => m.id === source?.created_by,
                      );
                      return actor ? <Avatar member={actor} /> : null;
                    })()}
                  <b>
                    {n.seen ? "" : "● "}
                    {n.kind}
                  </b>
                  <span>
                    {data.rows.find((r) => r.id === n.record_id)?.title ||
                      "內容已移除"}
                  </span>
                  <small>{stamp(n.at)}</small>
                </button>
              ))
          ) : (
            <Empty>目前沒有家庭通知</Empty>
          )}
        </div>
      </>
    );
  if (!catalog[page])
    return (
      <Empty action={<button onClick={() => path("home")}>回到首頁</button>}>
        找不到這個頁面
      </Empty>
    );
  const [title, sub, type] = catalog[page],
    isTasks = ["tasks", "shopping", "lists"].includes(page),
    isRead = (r: Entry) =>
      data.marks.some(
        (m) =>
          m.kind === "read" && m.record_id === r.id && m.at >= r.activity_at,
      ),
    items =
      page === "trash"
        ? data.rows.filter((x) => x.deleted_at)
        : page === "archive"
          ? data.rows.filter(
              (x) =>
                !x.deleted_at &&
                (x.archived_at ||
                  data.polls.some(
                    (p) =>
                      p.record_id === x.id &&
                      p.deadline &&
                      Date.parse(p.deadline) < Date.now(),
                  )),
            )
          : page === "search"
            ? data.rows.filter((x) => !x.deleted_at)
            : live(data.rows),
    rows = items
      .filter(
        (r) =>
          (!type || r.kind === type) &&
          (!kind || r.kind === kind) &&
          (page !== "bookmarks" ||
            data.marks.some(
              (m) => m.kind === "bookmark" && m.record_id === r.id,
            )) &&
          (!q ||
            [
              r.title,
              r.body,
              r.category,
              ...Object.values(r.details).map(String),
            ]
              .join(" ")
              .toLocaleLowerCase()
              .includes(q.toLocaleLowerCase())) &&
          (!author ||
            (isTasks
              ? r.details.assignees?.includes(author)
              : r.created_by === author)) &&
          (!cat || r.category === cat) &&
          (!day || r.created_at.slice(0, 10) >= day) &&
          (!unread || !isRead(r)) &&
          (!state ||
            (state === "我的待辦"
              ? r.details.assignees?.includes(me.id)
              : state === "已逾期"
                ? r.start_date && r.start_date < today() && !r.completed_at
                : state === "即將到期"
                  ? r.start_date &&
                    r.start_date >= today() &&
                    Date.parse(r.start_date) - Date.parse(today()) <=
                      604800000 &&
                    !r.completed_at
                  : r.status === state)),
      )
      .sort(
        (a, b) =>
          Number(b.pinned) - Number(a.pinned) ||
          (sort === "名稱"
            ? a.title.localeCompare(b.title, "zh-TW")
            : sort === "排序"
              ? a.position - b.position
              : sort === "最新發布"
                ? b.created_at.localeCompare(a.created_at)
                : b.activity_at.localeCompare(a.activity_at)),
      );
  const completed = rows.filter((r) => r.completed_at),
    check = ["tasks", "shopping"].includes(page),
    categories = data.categories.filter(
      (c) => !c.archived && (!type || c.scope === type),
    );
  return (
    <>
      {!embedded && (
        <Heading
          title={title}
          eyebrow={sub}
          action={
            type ? (
              <button className="primary" onClick={() => edit({ kind: type })}>
                <Plus size={16} />
                {type === "discussion" ? "發起討論" : "新增"}
              </button>
            ) : undefined
          }
        />
      )}
      {page === "trash" && (
        <p>刪除後保留 30 天。打開項目即可查看刪除者及還原。</p>
      )}
      <section className="panel">
        {embedded && (
          <header className="list-heading">
            {page !== "lists" && (
              <h2>
                <button
                  className="section-toggle"
                  aria-expanded={expanded}
                  onClick={() => setExpanded(!expanded)}
                >
                  {sectionTitle}
                </button>
              </h2>
            )}
            <button
              aria-label={"搜尋" + (sectionTitle || title)}
              aria-expanded={searching}
              onClick={() => {
                setExpanded(true);
                showSearch(!searching);
              }}
            >
              <Search size={18} />
            </button>
            <button
              aria-label="排序、篩選及分類"
              aria-expanded={tools}
              onClick={() => {
                setExpanded(true);
                showTools(!tools);
              }}
            >
              ⋯
            </button>
          </header>
        )}
        {expanded && (
          <>
            {(!embedded || searching) && (
              <label className="search">
                <Search size={17} />
                <input
                  aria-label="搜尋"
                  type="search"
                  placeholder={
                    page === "search"
                      ? "輸入關鍵字搜尋家庭資料"
                      : "搜尋" + (type ? labels[type] : "內容")
                  }
                  value={q}
                  onChange={(e) => query(e.target.value)}
                />
              </label>
            )}
            {embedded && (q || cat || author || state) && (
              <button
                className="text-btn"
                onClick={() => {
                  query("");
                  category("");
                  member("");
                  status("");
                }}
              >
                已套用搜尋或篩選 · 清除
              </button>
            )}
            {(!embedded || tools) && (
              <div className="list-tools">
                <div className="toolbar">
                  <select
                    aria-label="排序"
                    value={sort}
                    onChange={(e) => order(e.target.value)}
                  >
                    {["最近活動", "最新發布", "名稱", "排序"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <details className="filters">
                  <summary>篩選條件</summary>
                  <div className="toolbar">
                    <select
                      aria-label="成員篩選"
                      value={author}
                      onChange={(e) => member(e.target.value)}
                    >
                      <option value="">
                        {isTasks ? "所有負責人" : "所有作者"}
                      </option>
                      {data.members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nickname}
                        </option>
                      ))}
                    </select>
                    {categories.length > 0 && (
                      <select
                        aria-label="分類篩選"
                        value={cat}
                        onChange={(e) => category(e.target.value)}
                      >
                        <option value="">所有分類</option>
                        {categories.map((c) => (
                          <option key={c.id}>{c.name}</option>
                        ))}
                      </select>
                    )}
                    {(page === "tasks" || page === "forum") && (
                      <select
                        aria-label="狀態篩選"
                        value={state}
                        onChange={(e) => status(e.target.value)}
                      >
                        <option value="">所有狀態</option>
                        {(page === "tasks"
                          ? [
                              "我的待辦",
                              "即將到期",
                              "已逾期",
                              "尚未開始",
                              "進行中",
                            ]
                          : ["討論中", "待決定", "已決定", "已結案"]
                        ).map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    )}
                    {page === "search" && (
                      <>
                        <select
                          value={kind}
                          aria-label="功能類型"
                          onChange={(e) => filterKind(e.target.value)}
                        >
                          <option value="">全部功能</option>
                          {Object.entries(labels).map(([k, l]) => (
                            <option key={k} value={k}>
                              {l}
                            </option>
                          ))}
                        </select>
                        <label>
                          發布日期自
                          <input
                            type="date"
                            value={day}
                            onChange={(e) => since(e.target.value)}
                          />
                        </label>
                      </>
                    )}
                    {page === "forum" && (
                      <label className="inline">
                        <input
                          type="checkbox"
                          checked={unread}
                          onChange={(e) => onlyUnread(e.target.checked)}
                        />
                        只看未讀
                      </label>
                    )}
                  </div>
                </details>
                {page === "shopping" && (
                  <details className="filters">
                    <summary>自訂採買分類</summary>
                    <form
                      className="quickinput"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        const name = String(
                          new FormData(form).get("name") || "",
                        ).trim();
                        if (
                          name &&
                          (await run(() =>
                            checked(
                              sb
                                .from("categories")
                                .insert({ scope: "shopping", name }),
                            ),
                          ))
                        )
                          form.reset();
                      }}
                    >
                      <input
                        aria-label="採買分類名稱"
                        name="name"
                        required
                        maxLength={64}
                      />
                      <button>加入分類</button>
                    </form>
                  </details>
                )}
              </div>
            )}
            {page === "forum" && (
              <button
                className="text-btn"
                onClick={() => run(() => rpc("read_all"))}
              >
                全部標記已讀
              </button>
            )}
            <Rows
              rows={isTasks ? rows.filter((r) => !r.completed_at) : rows}
              check={check}
              search={page === "search" ? q : undefined}
            />
            {page === "shopping" && sort === "排序" && rows.length > 1 && (
              <details className="fold">
                <summary>調整採買順序</summary>
                {rows
                  .filter((r) => !r.completed_at && !r.parent_id)
                  .map((r, i, a) => (
                    <div className="orderrow" key={r.id}>
                      {r.title}
                      <button
                        disabled={!i}
                        onClick={() =>
                          run(() =>
                            rpc("move_item", {
                              rid: r.id,
                              anchor: a[i - 1].id,
                            }),
                          )
                        }
                      >
                        上移
                      </button>
                      <button
                        disabled={i === a.length - 1}
                        onClick={() =>
                          run(() =>
                            rpc("move_item", {
                              rid: a[i + 1].id,
                              anchor: r.id,
                            }),
                          )
                        }
                      >
                        下移
                      </button>
                    </div>
                  ))}
              </details>
            )}
            {isTasks && type && (
              <details className="add-item">
                <summary>＋ 快速新增{labels[type]}</summary>
                <form
                  className="quickinput"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!quick.trim() || busy) return;
                    setBusy(true);
                    try {
                      if (
                        await run(async () => {
                          await write({ kind: type, title: quick.trim() });
                        })
                      )
                        input("");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <input
                    aria-label="快速新增"
                    placeholder={"快速新增" + labels[type] + "…"}
                    value={quick}
                    maxLength={300}
                    onChange={(e) => input(e.target.value)}
                  />
                  <button disabled={busy || !quick.trim()}>
                    <Plus size={18} />
                    {busy ? "儲存中…" : "加入"}
                  </button>
                </form>
              </details>
            )}
          </>
        )}
      </section>
    </>
  );
}
