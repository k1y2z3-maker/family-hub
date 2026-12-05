import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ListChecks,
  LockKeyhole,
  Moon,
  Sun,
} from "lucide-react";
import { base, login, rpc, sb } from "./client";
import { cached, purge } from "./cache";
import { readable } from "./context";
import Workspace from "./Workspace";
import { Startup } from "./Startup";
const authKey = "family-hub-last-user";
export default function Auth() {
  const [session, setSession] = useState<Session | null>(null),
    [ready, setReady] = useState(false),
    [identity, setIdentity] = useState(""),
    [error, setError] = useState(""),
    [attempt, retry] = useState(0),
    [dark, setDark] = useState(() => document.documentElement.dataset.theme === "dark"),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const { data } = sb.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const id = session?.user.id || "";
  useEffect(() => {
    let current = true;
    setError("");
    setIdentity("");
    async function verify() {
      const previous = localStorage.getItem(authKey);
      if (previous && previous !== id) {
        await purge(previous);
        localStorage.removeItem(authKey);
      }
      if (!id) return;
      if (!navigator.onLine) {
        const saved = await cached(id, "snapshot");
        if (
          !saved ||
          previous !== id ||
          !session?.expires_at ||
          session.expires_at * 1000 <= Date.now()
        )
          throw Error("首次登入或授權已到期，請連網確認家庭資格。");
      } else {
        try {
          await rpc("claim_membership");
        } catch (e) {
          if ((e as { code?: string }).code === "42501") await purge(id);
          throw e;
        }
      }
      if (current) {
        localStorage.setItem(authKey, id);
        setIdentity(id);
        const dest = sessionStorage.getItem("fh-return");
        if (dest && /^#\/[a-z0-9/-]+$/i.test(dest)) {
          history.replaceState(null, "", base + dest);
          sessionStorage.removeItem("fh-return");
        }
      }
    }
    if (ready)
      verify().catch((e) => {
        if (current) setError(readable(e));
      });
    return () => {
      current = false;
    };
  }, [id, ready, attempt]);
  async function logout() {
    setIdentity("");
    if (id) {
      const reg = await navigator.serviceWorker
        ?.getRegistration(base)
        .catch(() => undefined);
      const sub = await reg?.pushManager?.getSubscription().catch(() => null);
      if (sub) {
        await sub.unsubscribe().catch(() => false);
        if (navigator.onLine)
          await sb.rpc("forget_push", { address: sub.endpoint });
      }
      await purge(id);
    }
    try {
      if (navigator.onLine) await sb.auth.signOut({ scope: "local" });
    } finally {
      localStorage.removeItem("family-hub-auth-v1");
      localStorage.removeItem("family-hub-auth-v1-code-verifier");
      localStorage.removeItem(authKey);
      sessionStorage.removeItem("fh-return");
      location.replace(base);
    }
  }
  function theme(v: boolean) {
    setDark(v);
    try { localStorage.setItem("fh-theme", v ? "dark" : "light"); } catch {}
    document.documentElement.dataset.theme = v ? "dark" : "light";
  }
  useEffect(() => {
    if (!identity) theme(dark);
  }, [identity, dark]);
  if (id && identity === id)
    return (
      <Workspace
        key={id}
        id={id}
        logout={logout}
        revoke={async () => {
          await purge(id);
          setIdentity("");
          setError("家庭成員資格已失效，請切換帳號。");
        }}
      />
    );
  if (!error && (!ready || id)) return <Startup />;
  return (
    <div className="gate">
      <div className="status-safe-spacer" aria-hidden="true" />
      <header>
        <div className="brand">
          <img alt="" src={base + "art/favicon.png"} />
          <strong>Family Hub</strong>
        </div>
        <button
          className="icon"
          aria-label="切換顯示主題"
          onClick={() => theme(!dark)}
        >
          {dark ? <Sun /> : <Moon />}
        </button>
      </header>
      <main className="gate-card">
        <section className="gate-art">
          <img
            src={base + "art/neighborhood.webp"}
            alt="暖色屋瓦與樹蔭交錯的家庭街景"
          />
          <div className="gate-copy">
            <span className="eyebrow">FAMILY HUB</span>
            <h1>家庭生活手記</h1>
          </div>
        </section>
        <section className="gate-form">
          <div className="private-label">
            <LockKeyhole size={15} /> 私人家庭空間
          </div>
          <h2>
            {error ? "確認家庭成員資格" : id ? "正在開啟家庭空間" : "歡迎回家"}
          </h2>
          <p>
            {error ||
              (!ready
                ? "正在恢復登入狀態…"
                : id
                  ? "正在確認帳號與家庭成員權限。"
                  : "用家人授權的 Google 帳號登入，一起討論、安排活動，記下家裡的大小事。")}
          </p>
          {!id ? (
            <button
              className="google"
              disabled={!ready || busy}
              onClick={async () => {
                try {
                  setBusy(true);
                  await login(true);
                } catch (e) {
                  setError(readable(e));
                  setBusy(false);
                }
              }}
            >
              <b>G</b>使用 Google 帳號登入
              <ArrowUpRight size={18} />
            </button>
          ) : (
            error && (
              <div className="actions">
                <button onClick={() => retry(attempt + 1)}>重新確認</button>
                <button
                  onClick={() => logout().catch((e) => setError(readable(e)))}
                >
                  切換帳號
                </button>
              </div>
            )
          )}
          <div className="gate-links">
            <span>
              <BookOpen />
              家庭討論
            </span>
            <span>
              <ListChecks />
              共享清單
            </span>
            <span>
              <CalendarDays />
              家庭行程
            </span>
          </div>
        </section>
      </main>
      <footer>
        <span>Family Hub · 家庭專用 · 繁體中文</span>
        <nav className="policy-links" aria-label="服務政策">
          <a href={base + "privacy.html"}>隱私權政策</a>
          <a href={base + "terms.html"}>服務條款</a>
        </nav>
      </footer>
    </div>
  );
}
