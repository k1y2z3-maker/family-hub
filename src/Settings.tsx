import { useState } from "react";
import { useHub } from "./context";
import { Card, Heading } from "./components";
import { rpc, sb, base } from "./client";
import { checked, pref } from "./data";
import { upload } from "./media";
import { blocks, blockOrder, quickDefault, defaultHidden } from "./Dashboard";
import { labels, type Kind } from "./types";
export const notificationKinds = [
  "公告",
  "回覆",
  "提及",
  "指派",
  "到期",
  "逾期",
  "投票",
  "投票截止",
  "活動",
  "重要日期",
  "結論",
  "新討論",
  "新留言",
];
export async function pushEnable() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window))
    throw Error("此瀏覽器尚無推播支援，iPhone 請從主畫面 App 開啟。");
  const key = import.meta.env.VITE_VAPID_PUBLIC_KEY;
  if (!key) throw Error("管理員尚未設定推播公開金鑰。");
  if ((await Notification.requestPermission()) !== "granted")
    throw Error("尚未授予通知權限");
  const reg = await navigator.serviceWorker.getRegistration(base);
  if (!reg) throw Error("請先安裝或重新開啟正式 PWA");
  const sub =
    (await reg.pushManager.getSubscription()) ||
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: Uint8Array.from(
        atob(key.replace(/-/g, "+").replace(/_/g, "/")),
        (c) => c.charCodeAt(0),
      ),
    }));
  await rpc("register_push", { sub: sub.toJSON() });
}
export default function Settings() {
  const { me, data, run, logout, message } = useHub(),
    p = data.prefs,
    [nick, setNick] = useState(me.nickname),
    [color, setColor] = useState(me.color);
  const save = (v: Record<string, unknown>) => run(() => pref(me.id, v)),
    order: string[] = blockOrder(p.blocks),
    hidden: string[] = p.hidden || (p.blocks ? ["投票提醒"] : defaultHidden),
    short: string[] = (p.shortcuts || quickDefault).filter(k => k !== "collection");
  return (
    <>
      <Heading title="個人設定" eyebrow="PREFERENCES" />
      <Card title="個人資料">
        <form
          className="formgrid"
          onSubmit={(e) => {
            e.preventDefault();
            run(() =>
              checked(
                sb
                  .from("members")
                  .update({ nickname: nick, color })
                  .eq("id", me.id),
              ),
            );
          }}
        >
          <label>
            家庭暱稱
            <input
              required
              maxLength={60}
              value={nick}
              onChange={(e) => setNick(e.target.value)}
            />
          </label>
          <label>
            代表色
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
            />
          </label>
          <button>儲存個人資料</button>
        </form>
        <label className="file">
          更換頭像
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) run(() => upload(f, null, "avatar"));
            }}
          />
        </label>
      </Card>
      <Card title="閱讀與外觀">
        <div className="chips">
          {[
            ["system", "跟隨系統"],
            ["light", "暖大地"],
            ["dark", "午夜藍"],
          ].map(([v, t]) => (
            <button
              key={v}
              className={(p.theme || "light") === v ? "selected" : ""}
              onClick={() => save({ theme: v })}
            >
              {t}
            </button>
          ))}
        </div>
        <label className="inline">
          <input
            type="checkbox"
            checked={!!p.large}
            onChange={(e) => save({ large: e.target.checked })}
          />
          大字模式
        </label>
      </Card>
      <Card title="首頁配置">
        {order.map((s, i) => (
          <div key={s} className="orderrow">
            <label className="inline">
              <input
                type="checkbox"
                checked={!hidden.includes(s)}
                onChange={() =>
                  save({
                    hidden: hidden.includes(s)
                      ? hidden.filter((x) => x !== s)
                      : [...hidden, s],
                  })
                }
              />
              {s === "重要公告" ? "家庭公布欄" : s}
            </label>
            <button
              disabled={!i}
              onClick={() => {
                const n = [...order];
                [n[i - 1], n[i]] = [n[i], n[i - 1]];
                save({ blocks: n });
              }}
            >
              上移
            </button>
          </div>
        ))}
        <h3>常用入口</h3>
        <div className="chips">
          {(
            [
              "discussion",
              "task",
              "shopping",
              "list",
              "event",
              "trip",
              "collection",
            ] as Kind[]
          ).map((k) => (
            <button
              className={short.includes(k) ? "selected" : ""}
              key={k}
              onClick={() =>
                save({
                  shortcuts: short.includes(k)
                    ? short.filter((x) => x !== k)
                    : [...short, k],
                })
              }
            >
              {labels[k]}
            </button>
          ))}
        </div>
        <button
          onClick={() =>
            save({ blocks, hidden: defaultHidden, shortcuts: quickDefault })
          }
        >
          恢復預設首頁
        </button>
      </Card>
      <Card title="通知偏好">
        <div className="chips">
          {notificationKinds.map((k) => (
            <label className="inline" key={k}>
              <input
                type="checkbox"
                checked={p.notify?.[k] ?? !["新討論", "新留言"].includes(k)}
                onChange={(e) =>
                  save({ notify: { ...p.notify, [k]: e.target.checked } })
                }
              />
              {k}
            </label>
          ))}
        </div>
        <form
          className="formgrid"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            save({ quietStart: f.get("start"), quietEnd: f.get("end") });
          }}
        >
          <label>
            推播勿擾開始
            <input type="time" name="start" defaultValue={p.quietStart} />
          </label>
          <label>
            勿擾結束（台北時間）
            <input type="time" name="end" defaultValue={p.quietEnd} />
          </label>
          <button>儲存勿擾時段</button>
        </form>
        <div className="actions">
          <button
            onClick={async () => {
              if (await run(pushEnable)) message("此裝置已啟用推播");
            }}
          >
            啟用此裝置推播
          </button>
          <button
            onClick={() =>
              run(async () => {
                const s = await (
                  await navigator.serviceWorker?.getRegistration(base)
                )?.pushManager?.getSubscription();
                if (s) {
                  await s.unsubscribe();
                  await rpc("forget_push", { address: s.endpoint });
                }
                message("此裝置已關閉推播");
              })
            }
          >
            關閉裝置推播
          </button>
        </div>
      </Card>
      <button onClick={() => logout().catch((e) => message(e.message))}>
        登出或切換 Google 帳號
      </button>
    </>
  );
}
