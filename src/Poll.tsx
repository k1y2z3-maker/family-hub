import { useState } from "react";
import { useHub } from "./context";
import { rpc } from "./client";
import type { Entry } from "./types";
export default function Voting({ row }: { row: Entry }) {
  const { data, me, run, edit } = useHub(),
    p = data.polls.find((p) => p.record_id === row.id),
    vs = data.votes.filter((v) => v.poll_id === p?.id),
    mine = vs.find((v) => v.owner === me.id),
    [selected, select] = useState<number[]>(mine?.choices || []),
    [mode, change] = useState("single"),
    [editing, setEditing] = useState(false);
  const allowed = me.id === row.created_by || me.role === "admin",
    expired = !!p?.deadline && new Date(p.deadline) <= new Date(),
    votes =
      p?.options.map((_, i) => vs.filter((v) => v.choices.includes(i))) || [],
    max = Math.max(...votes.map((v) => v.length), 0);
  if (!p && !allowed) return null;
  return (
    <details className="panel poll" open={p ? true : undefined}>
      <summary>{p ? "討論投票 · " + p.title : "附加投票或日期共識"}</summary>
      {!p || editing ? (
        <form
          className="formgrid"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (
              await run(() =>
                rpc("define_poll", {
                  rid: row.id,
                  payload: {
                    title: f.get("title"),
                    description: f.get("desc"),
                    mode,
                    options: String(f.get("opts"))
                      .split("\n")
                      .map((s) => s.trim())
                      .filter(Boolean),
                    deadline: f.get("end")
                      ? new Date(f.get("end") + "+08:00").toISOString()
                      : null,
                    changeable: f.get("change") === "on",
                  },
                }),
              )
            )
              setEditing(false);
          }}
        >
          <label>
            投票標題
            <input name="title" defaultValue={p?.title} required />
          </label>
          <label>
            說明
            <input name="desc" defaultValue={p?.description} />
          </label>
          <label>
            類型
            <select value={mode} onChange={(e) => change(e.target.value)}>
              <option value="single">單選</option>
              <option value="multi">複選</option>
              <option value="date">日期共識</option>
            </select>
          </label>
          <label>
            {mode === "date"
              ? "候選日期（每行 YYYY-MM-DD）"
              : "選項（每行一個）"}
            <textarea
              required
              name="opts"
              defaultValue={p?.options.join("\n")}
            />
          </label>
          <label>
            截止時間（台北）
            <input type="datetime-local" name="end" />
          </label>
          <label className="inline">
            <input
              type="checkbox"
              name="change"
              defaultChecked={p?.changeable ?? true}
            />
            允許修改選票
          </label>
          <button className="primary">儲存投票</button>
        </form>
      ) : (
        <>
          <p>{p.description}</p>
          <small>
            {expired
              ? "已截止"
              : p.deadline
                ? "截止 " +
                  new Date(p.deadline).toLocaleString("zh-TW", {
                    timeZone: "Asia/Taipei",
                    hour12: false,
                  })
                : "開放投票"}{" "}
            · {vs.length} 人已回覆
          </small>
          {p.options.map((s, i) => (
            <div className="ballot" key={s}>
              <label className="inline">
                <input
                  type={p.mode === "single" ? "radio" : "checkbox"}
                  disabled={expired || (!!mine && !p.changeable)}
                  checked={selected.includes(i)}
                  onChange={() =>
                    select(
                      p.mode === "single"
                        ? [i]
                        : selected.includes(i)
                          ? selected.filter((n) => n !== i)
                          : [...selected, i],
                    )
                  }
                />
                {s}
              </label>
              <progress max={Math.max(vs.length, 1)} value={votes[i].length} />
              <small>
                {votes[i].length} 人 ·{" "}
                {vs.length
                  ? Math.round((votes[i].length / vs.length) * 100)
                  : 0}
                %{" "}
                {votes[i]
                  .map(
                    (v) => data.members.find((m) => m.id === v.owner)?.nickname,
                  )
                  .join("、")}
                {p.mode === "date" &&
                  votes[i].length > 0 &&
                  (votes[i].length ===
                  data.members.filter((m) => m.active).length
                    ? " · 全員可參加"
                    : votes[i].length === max
                      ? " · 最多人可參加"
                      : "")}
              </small>
              {p.mode === "date" && (
                <div className="actions">
                  {(["event", "trip"] as const).map((k) => (
                    <button
                      key={k}
                      onClick={() =>
                        edit({
                          kind: k,
                          seed: {
                            title: row.title,
                            start_date: s,
                            source_id: row.id,
                          },
                        })
                      }
                    >
                      {k === "event" ? "建立活動" : "建立旅遊"}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          <p>
            尚未回覆 ·{" "}
            {data.members
              .filter((m) => m.active && !vs.some((v) => v.owner === m.id))
              .map((m) => m.nickname)
              .join("、") || "全員已回覆"}
          </p>
          <div className="actions">
            <button
              className="primary"
              disabled={expired || (!!mine && !p.changeable)}
              onClick={() =>
                run(() => rpc("cast_vote", { pid: p.id, selection: selected }))
              }
            >
              {mine ? "更新選票" : "送出選票"}
            </button>
            {!vs.length && allowed && (
              <button
                onClick={() => {
                  change(p.mode);
                  setEditing(true);
                }}
              >
                修改投票
              </button>
            )}
          </div>
        </>
      )}
    </details>
  );
}
