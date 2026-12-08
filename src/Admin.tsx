import { useState } from "react";
import { useHub } from "./context";
import { Heading, Card } from "./components";
import { rpc, sb, stamp } from "./client";
import { checked, table } from "./data";
import { upload, Photo } from "./media";
import { path } from "./types";
export default function Admin() {
  const { data, me, run, message, sync } = useHub(),
    [name, setName] = useState(data.home.name),
    [symbol, setSymbol] = useState(data.home.symbol),
    [slots, show] = useState<any[] | null>(null),
    [logs, history] = useState<any[] | null>(null),
    [categoryType, scope] = useState("discussion"),
    [draft, text] = useState(""),
    [health, setHealth] = useState<any>(),
    [largeImages, setLargeImages] = useState<any[]>([]),
    [audit, setAudit] = useState<any[]>([]);
  return (
    <>
      <Heading title="系統管理" eyebrow="HOUSEHOLD ADMIN" />
      <Card title="家庭識別">
        <form
          className="formgrid"
          onSubmit={(e) => {
            e.preventDefault();
            run(() =>
              checked(
                sb.from("household").update({ name, symbol }).eq("id", true),
              ),
            );
          }}
        >
          <label>
            家庭名稱
            <input
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            代表圖示
            <input
              maxLength={4}
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
            />
          </label>
          <button>儲存家庭名稱與圖示</button>
        </form>
        <label className="file">
          更換家庭封面
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) run(() => upload(f, null, "cover"));
            }}
          />
        </label>
      </Card>
      <Card title="服務狀態">
        <p>App 1.1.31 · 最近同步狀態 {sync}</p>
        <button
          onClick={() => run(async () => setHealth(await rpc("system_health")))}
        >
          查詢資料庫及容量
        </button>
        {health && (
          <div>
            <p>
              Migration {health.schema} · 啟用 {health.members} 位成員
            </p>
            <p>
              圖片 {health.files} 張 · {(health.bytes / 1048576).toFixed(1)} MiB
              · 免費容量約 {((health.bytes / 1e9) * 100).toFixed(1)}%
            </p>
            {health.bytes > 8e8 && <p>圖片容量已超過 80%</p>}
            <p>
              推播最近送達服務回應{" "}
              {health.last_push ? stamp(health.last_push) : "尚無紀錄"}
            </p>
          </div>
        )}
        <button
          onClick={() =>
            run(async () => setLargeImages(await rpc("large_images")))
          }
        >
          較大圖片
        </button>
        {largeImages.map((x) => (
          <div className="fact" key={x.path}>
            {x.path.split("/").pop()} · {Math.ceil(x.bytes / 1024)} KB
          </div>
        ))}
        <small>
          上次備份{" "}
          {data.home.last_backup ? stamp(data.home.last_backup) : "尚無紀錄"}
        </small>
      </Card>
      <Card title="家庭成員權限">
        <button
          onClick={() =>
            run(async () => show(await table("member_slots", "slot")))
          }
        >
          載入授權名單
        </button>
        {slots?.map((s) => (
          <div key={s.slot} className="member-slot-card">
          <div className="orderrow">
            <span>
              {s.email}
              <small>
                {s.role} · {s.active ? "啟用" : "停用"}
              </small>
            </span>
            <button
              disabled={s.user_id === me.id}
              onClick={() =>
                run(async () => {
                  await rpc("set_member", {
                    slot_no: s.slot,
                    enabled: !s.active,
                    member_role: s.role,
                  });
                  show(await table("member_slots", "slot"));
                })
              }
            >
              {s.active ? "停用" : "啟用"}
            </button>
            <button
              disabled={s.user_id === me.id}
              onClick={() => {
                if (confirm("確認變更此成員的管理權限？"))
                  run(async () => {
                    await rpc("set_member", {
                      slot_no: s.slot,
                      enabled: s.active,
                      member_role: s.role === "admin" ? "member" : "admin",
                    });
                    show(await table("member_slots", "slot"));
                  });
              }}
            >
              變更角色
            </button>
          </div>
          {!s.user_id && s.active && s.role === "member" && (
            <div className="default-avatar-setting">
              <span className="avatar member-avatar">{s.default_avatar ? <Photo name={s.default_avatar} alt="預設頭像" /> : "家"}</span>
              <label className="file">
                {s.default_avatar ? "更換預設頭像" : "上傳預設頭像"}
                <input type="file" accept="image/*" onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) run(async () => { await upload(f, null, "default-avatar", undefined, s.slot); show(await table("member_slots", "slot")); });
                }} />
              </label>
            </div>
          )}
          <small>{s.user_id ? "已登入 · 本人可自行更換頭像" : "尚未登入"}</small>
          </div>
        ))}
      </Card>
      <Card title="分類管理">
        <select
          aria-label="分類群組"
          value={categoryType}
          onChange={(e) => scope(e.target.value)}
        >
          {[
            ["discussion", "討論"],
            ["shopping", "採買"],
            ["collection", "收藏"],
          ].map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        {data.categories
          .filter((c) => c.scope === categoryType)
          .map((c) => (
            <div key={c.id} className="orderrow">
              <span>{c.name}</span>
              <button
                onClick={() => {
                  const n = prompt("分類名稱", c.name);
                  if (n?.trim())
                    run(() =>
                      rpc("rename_category", { cid: c.id, new_name: n.trim() }),
                    );
                }}
              >
                改名
              </button>
              <button
                onClick={() =>
                  run(() =>
                    checked(
                      sb
                        .from("categories")
                        .update({ position: c.position - 1 })
                        .eq("id", c.id),
                    ),
                  )
                }
              >
                上移
              </button>
              <button
                onClick={() =>
                  run(() =>
                    checked(
                      sb
                        .from("categories")
                        .update({ archived: !c.archived })
                        .eq("id", c.id),
                    ),
                  )
                }
              >
                {c.archived ? "恢復" : "封存"}
              </button>
            </div>
          ))}
        <form
          className="quickinput"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await run(() =>
                checked(
                  sb
                    .from("categories")
                    .insert({ scope: categoryType, name: draft.trim() }),
                ),
              )
            )
              text("");
          }}
        >
          <input
            required
            placeholder="新分類"
            value={draft}
            onChange={(e) => text(e.target.value)}
          />
          <button>新增</button>
        </form>
      </Card>
      <Card title="維護與資料備份">
        <div className="actions">
          <button onClick={() => path("trash")}>最近刪除</button>
          <button onClick={() => path("archive")}>歷史封存</button>
          <button
            onClick={() =>
              run(async () => {
                const { backup } = await import("./backup");
                await backup();
                message("備份已產生，請妥善保存 ZIP");
              })
            }
          >
            匯出 JSON、CSV 與圖片
          </button>
          <label className="file">
            預覽還原
            <input
              type="file"
              accept=".zip"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file)
                  run(async () => {
                    const { restore } = await import("./backup");
                    await restore(file, message);
                  });
              }}
            />
          </label>
          <button
            onClick={() =>
              run(async () => {
                const { data, error } = await sb
                  .from("revisions")
                  .select("action,at,actor,record_id")
                  .order("id", { ascending: false })
                  .limit(100);
                if (error) throw error;
                history(data);
              })
            }
          >
            最近 100 筆協作紀錄
          </button>
          <button
            onClick={() =>
              run(async () => setAudit(await table("admin_log", "id")))
            }
          >
            系統活動紀錄
          </button>
          <button
            onClick={() =>
              run(async () => {
                await navigator.clipboard.writeText(
                  "Family Hub 1.1.2 · " +
                    new Date().toISOString() +
                    " · " +
                    sync,
                );
                message("已複製診斷摘要，可交給維護者");
              })
            }
          >
            複製錯誤回報資訊
          </button>
        </div>
        {audit
          .slice(-100)
          .reverse()
          .map((v) => (
            <div className="fact" key={v.id}>
              {stamp(v.at)} · {v.operation}
            </div>
          ))}
        {logs?.map((v, i) => (
          <div className="fact" key={i}>
            {stamp(v.at)} · {v.action} ·{" "}
            {data.members.find((m) => m.id === v.actor)?.nickname}
          </div>
        ))}
      </Card>
    </>
  );
}
