import { useCallback, useEffect, useRef, useState } from "react";
import {
  House,
  MessagesSquare,
  ListChecks,
  CalendarDays,
  Menu,
  Bell,
  Plus,
  Map,
  Bookmark,
  Settings,
  Search,
  LogOut,
  X,
} from "lucide-react";
import { base, rpc, sb } from "./client";
import { snapshot, offlineCopy } from "./data";
import { cached } from "./cache";
import { HubContext, readable, type EditorSeed, type Hub } from "./context";
import { path, type Snapshot, type Kind, labels } from "./types";
import Editor from "./Editor";
import { Startup } from "./Startup";
import Pages from "./Pages";
import { Photo } from "./media";
export const quickKinds: Kind[] = [
  "discussion",
  "task",
  "shopping",
  "list",
  "event",
  "trip",
  "collection",
];
const primary = [
  ["home", "首頁", House],
  ["forum", "討論", MessagesSquare],
  ["tasks", "待辦", ListChecks],
  ["calendar", "行事曆", CalendarDays],
  ["more", "更多", Menu],
] as const;
export default function Workspace({
  id,
  logout,
  revoke,
}: {
  id: string;
  logout: () => Promise<void>;
  revoke: () => Promise<void>;
}) {
  const [data, set] = useState<Snapshot>(),
    [route, go] = useState(location.hash.slice(2) || "home"),
    [err, message] = useState(""),
    [sync, status] = useState("讀取中"),
    [online, net] = useState(navigator.onLine),
    [themeTick, tick] = useState(0);
  const memory = useRef<
    NonNullable<Awaited<ReturnType<typeof snapshot>>> | undefined
  >(undefined);
  const channelState = useRef("連線中");
  const alive = useRef(true),
    sequence = useRef(0),
    revokeRef = useRef(revoke);
  revokeRef.current = revoke;
  const reload = useCallback(async () => {
    const n = ++sequence.current;
    if (navigator.onLine && !memory.current) {
      const saved = await cached<Snapshot>(id, "snapshot").catch(() => undefined);
      if (alive.current && n === sequence.current && saved?.members.some(m => m.id === id)) {
        set(existing => existing || saved);
        status("正在同步最新資料");
      }
    }
    if (!navigator.onLine) {
      const d = await cached<Snapshot>(id, "snapshot");
      if (alive.current && n === sequence.current) {
        if (!d) throw Error("目前離線，且沒有可用的家庭資料。");
        set(d);
        message("");
        status("離線閱讀");
      }
      return;
    }
    const fresh = await snapshot(
      id,
      memory.current?.data,
      memory.current?.versions,
    );
    if (!fresh) {
      if (alive.current && n === sequence.current) {
        alive.current = false;
        set(undefined);
        await revokeRef.current();
      }
      return;
    }
    if (alive.current && n === sequence.current) {
      memory.current = fresh;
      set(fresh.data);
      message("");
      await cached(id, "snapshot", offlineCopy(fresh.data)).catch(() => {});
      status("資料已同步 · 即時" + channelState.current);
    }
  }, [id]);
  useEffect(() => {
    alive.current = true;
    const load = () =>
      reload().catch((e) => {
        if (alive.current) {
          message(readable(e));
          status("同步失敗");
        }
      });
    load();
    function network() {
      net(navigator.onLine);
      load();
    }
    function hash() {
      go(location.hash.slice(2) || "home");
      window.scrollTo(0, 0);
    }
    function visible() {
      if (!document.hidden) load();
    }
    const mq = matchMedia("(prefers-color-scheme:dark)"),
      change = () => tick((n) => n + 1);
    mq.addEventListener("change", change);
    window.addEventListener("hashchange", hash);
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    document.addEventListener("visibilitychange", visible);
    const timer = setInterval(() => {
      if (!document.hidden && navigator.onLine) load();
    }, 90000);
    return () => {
      alive.current = false;
      clearInterval(timer);
      mq.removeEventListener("change", change);
      window.removeEventListener("hashchange", hash);
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [reload]);
  const page = route.split("/")[0];
  useEffect(() => {
    let wait: number;
    const schedule = () => {
      clearTimeout(wait);
      wait = window.setTimeout(
        () => reload().catch((e) => message(readable(e))),
        300,
      );
    };
    const channel = sb.channel("fh-" + id + "-" + page);
    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "membership_changes",
        filter: "owner=eq." + id,
      },
      schedule,
    );
    const names = [
      "records",
      "notifications",
      "preferences",
      "marks",
      "members",
      "household",
      ...(["home", "item", "calendar", "forum"].includes(page)
        ? ["votes", "polls", "responses", "attachments", "categories"]
        : []),
    ];
    for (const table of names)
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        schedule,
      );
    channel.subscribe((s) => {
      channelState.current =
        s === "SUBSCRIBED"
          ? "已連線"
          : s === "CHANNEL_ERROR" || s === "TIMED_OUT"
            ? "中斷"
            : "連線中";
      if (s === "SUBSCRIBED") schedule();
      if (s === "CHANNEL_ERROR" || s === "TIMED_OUT")
        status("即時連線中斷，定期更新");
    });
    return () => {
      clearTimeout(wait);
      void sb.removeChannel(channel);
    };
  }, [page, id, reload]);
  useEffect(() => {
    if (!data) return;
    const pref = data.prefs.theme || "light";
    document.documentElement.dataset.theme =
      pref === "system"
        ? matchMedia("(prefers-color-scheme:dark)").matches
          ? "dark"
          : "light"
        : pref;
    try { localStorage.setItem("fh-theme", document.documentElement.dataset.theme || "light"); } catch {}
    document.documentElement.classList.toggle("large", !!data?.prefs.large);
  }, [data?.prefs, themeTick]);
  const run = async (fn: () => Promise<unknown>) => {
    try {
      if (!navigator.onLine) throw Error("目前離線，請連線後再儲存共享資料。");
      await fn();
      await reload();
      return true;
    } catch (e) {
      message(readable(e));
      return false;
    }
  };
  useEffect(() => {
    if (!err || !/^(此裝置已|備份已產生|私人草稿已同步|已複製)/.test(err))
      return;
    const timer = setTimeout(() => message(""), 3200);
    return () => clearTimeout(timer);
  }, [err]);
  const me = data?.members.find((m) => m.id === id);
  if (!data || !me)
    return <Startup error={err} retry={() => { message(""); reload().catch((e) => message(readable(e))); }} />;
  return (
    <HouseholdScreen
      data={data}
      me={me}
      reload={reload}
      run={run}
      online={online}
      sync={sync}
      logout={logout}
      route={route}
      err={err}
      message={message}
    />
  );
}
export function HouseholdScreen({
  data,
  me,
  reload,
  run,
  online,
  sync,
  logout,
  route,
  err,
  message,
}: Omit<Hub, "edit"> & { route: string; err: string }) {
  const page = route.split("/")[0];
  const [editor, edit] = useState<EditorSeed | null>(null),
    [quick, add] = useState(false);
  const nav = (r: string, label: string, Icon: typeof House) => (
    <button
      key={r}
      className={
        page === r || (r === "tasks" && ["shopping", "lists"].includes(page))
          ? "active"
          : ""
      }
      onClick={() => path(r)}
    >
      <Icon size={21} />
      <span>{label}</span>
    </button>
  );
  return (
    <HubContext.Provider
      value={{ data, me, reload, run, online, sync, edit, message, logout }}
    >
      <div className="shell">
        <aside>
          <div className="brand">
            <img src={base + "art/favicon.png"} alt="" />
            <strong>Family Hub</strong>
          </div>
          <nav>{primary.map(([r, l, i]) => nav(r, l, i))}</nav>
          <div className="nav-line" />
          <nav>
            {nav("trips", "家庭旅遊", Map)}
            {nav("collections", "共享收藏", Bookmark)}
            {nav("search", "全站搜尋", Search)}
            {nav("settings", "個人設定", Settings)}
          </nav>
          <div className="user">
            <span className="avatar" style={{ background: me.color }}>
              {me.avatar ? <Photo name={me.avatar} /> : me.nickname.slice(-1)}
            </span>
            <div>
              {me.nickname}
              <small>{me.role === "admin" ? "家庭管理員" : "家庭成員"}</small>
            </div>
            <button
              className="icon"
              aria-label="登出"
              onClick={() => logout().catch((e) => message(readable(e)))}
            >
              <LogOut size={16} />
            </button>
          </div>
        </aside>
        <main className={page === "home" ? "content home-content" : "content"}>
          <div className="status-safe-spacer" aria-hidden="true" />
          <header className="top">
            <span>
              {data.home.symbol} · {data.home.name} <i>/</i> 家庭生活手記
            </span>
            <div className="actions">
              <button
                className="icon bell"
                aria-label="通知中心"
                onClick={() => path("notifications")}
              >
                <Bell />
                {data.notices.some((n) => !n.seen) && <em />}
              </button>
              <button className="primary" onClick={() => add(true)}>
                <Plus size={18} />
                新增
              </button>
            </div>
          </header>
          {!online && (
            <div role="status" className="notice">
              離線閱讀中，共享資料將在連線後更新。
            </div>
          )}
          <Pages key={route} route={route} />
        </main>
        <nav className="bottom">{primary.map(([r, l, i]) => nav(r, l, i))}</nav>
      </div>
      {!!err && (
        <div role="alert" className="toast">
          {err}
          <button aria-label="關閉訊息" onClick={() => message("")}>
            <X size={18} />
          </button>
        </div>
      )}
      {quick && (
        <div className="scrim">
          <section className="modal" role="dialog" aria-label="快速新增">
            <header>
              <h2>快速新增</h2>
              <button
                className="icon"
                onClick={() => add(false)}
                aria-label="關閉"
              >
                <X />
              </button>
            </header>
            <div className="menu-grid">
              {[...quickKinds, "announcement"].map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    add(false);
                    edit(
                      k === "announcement"
                        ? { kind: "discussion", seed: { category: "家庭公告" } }
                        : { kind: k as Kind },
                    );
                  }}
                >
                  <Plus size={16} />
                  {k === "announcement" ? "家庭公告" : labels[k as Kind]}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
      {editor && <Editor config={editor} close={() => edit(null)} />}
    </HubContext.Provider>
  );
}
