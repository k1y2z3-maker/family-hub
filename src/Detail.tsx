import { useEffect, useState } from "react";
import { Archive, ArrowLeft, Bookmark, Edit3, Ellipsis, Link2, Plus, Share2, Trash2 } from "lucide-react";
import { useHub } from "./context";
import { base, rpc, safeUrl, sb, stamp } from "./client";
import { write, table } from "./data";
import { live, labels, path, type Entry, type Kind } from "./types";
import { fields } from "./fields";
import { Avatar, Card, Rows, Empty } from "./components";
import Voting from "./Poll";
import { Photo } from "./media";
function Rich({ s }: { s: string }) {
  return (
    <div className="prose">
      {s.split(/(\*\*[^*]+\*\*|https?:\/\/[^\s<>]+)/g).map((t, i) =>
        t.startsWith("**") ? (
          <b key={i}>{t.slice(2, -2)}</b>
        ) : safeUrl(t) ? (
          <a key={i} href={safeUrl(t)} target="_blank" rel="noreferrer">
            {t}
          </a>
        ) : (
          t
        ),
      )}
    </div>
  );
}
export default function Detail({ id }: { id: string }) {
  const { data, me, edit, run, message } = useHub(),
    r = data.rows.find((x) => x.id === id),
    [revisions, history] = useState<any[] | null>(null),
    [undoUntil, setUndoUntil] = useState(0),
    [readCount, count] = useState<number | null>(null),
    [reply, setReply] = useState(""),
    [sending, setSending] = useState(false),
    [quote, setQuote] = useState<Entry | null>(null),
    [target, choose] = useState(""),
    [conclude, open] = useState(false),
    [lastEditor, setLastEditor] = useState("");
  const [date, pick] = useState(""),
    [clone, copy] = useState(false),
    [candidate, withCandidate] = useState(true),
    [prep, withPrep] = useState(true);
  useEffect(() => {
    if (r?.kind === "discussion" && navigator.onLine) {
      rpc("mark_record", { rid: id, mark: "read" })
        .then(() => {
          if (r.category === "家庭公告")
            return rpc<number>("announcement_reads", { rid: id }).then(count);
        })
        .catch(() => {});
    }
  }, [id, r?.activity_at, r?.category]);
  useEffect(() => {
    if (!undoUntil) return;
    const timer = setTimeout(
      () => setUndoUntil(0),
      Math.max(0, undoUntil - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [undoUntil]);
  useEffect(() => {
    let active = true;
    if (r && r.version > 1 && navigator.onLine)
      sb.from("revisions")
        .select("actor")
        .eq("record_id", id)
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle()
        .then(({ data }) => {
          if (active) setLastEditor(data?.actor || "");
        });
    return () => {
      active = false;
    };
  }, [id, r?.version]);
  if (!r) return <Empty>找不到此項目，可能已被永久移除。</Empty>;
  const who = (id: string | null) =>
      data.members.find((m) => m.id === id)?.nickname || "家庭成員",
    active = live(data.rows),
    children = active
      .filter((x) => x.parent_id === id)
      .sort(
        (a, b) =>
          a.position - b.position || a.created_at.localeCompare(b.created_at),
      ),
    likes = data.responses.filter((x) => x.record_id === id),
    book = data.marks.some((m) => m.record_id === id && m.kind === "bookmark"),
    owned =
      !["discussion", "comment"].includes(r.kind) ||
      r.created_by === me.id ||
      me.role === "admin",
    writable = active.some((x) => x.id === id),
    childKinds: Partial<Record<Kind, Kind[]>> = {
      discussion: ["comment"],
      task: ["comment", "item"],
      shopping: ["comment"],
      list: ["item"],
      trip: [
        "comment",
        "stop",
        "candidate",
        "transport",
        "stay",
        "task",
        "list",
        "shopping",
      ],
      event: ["comment", "task", "list"],
    },
    from = (k: Kind) =>
      edit({
        kind: k,
        seed: {
          title: r.title,
          body: String(r.details.conclusion || r.body),
          details: Object.fromEntries(
            Object.entries(r.details).filter(([k]) =>
              ["url", "maps", "place", "destination"].includes(k),
            ),
          ),
          source_id: r.id,
          ...(["candidate", "stop"].includes(k)
            ? { parent_id: target || r.parent_id }
            : {}),
          ...(["task", "list", "shopping"].includes(k) &&
          ["event", "trip"].includes(r.kind)
            ? { parent_id: id }
            : {}),
        },
      }),
    action = (op: string) => run(() => write(r, r.version, op)),
    related = data.rows.filter((x) => x.source_id === id && !x.deleted_at);
  return (
    <>
      <button
        className="back"
        onClick={() =>
          path(
            (
              {
                discussion: "forum",
                comment: "item/" + r.parent_id,
                shopping: "shopping",
                task: "tasks",
                list: "lists",
                event: "calendar",
                trip: "trips",
                collection: "collections",
              } as Record<string, string>
            )[r.kind] || (r.parent_id ? "item/" + r.parent_id : "home"),
          )
        }
      >
        <ArrowLeft size={16} />
        返回{labels[r.kind]}
      </button>
      <article
        className={
          r.kind === "discussion" ? "panel article discussion" : "panel article"
        }
      >
        <small>
          {r.category || labels[r.kind]} · {r.status || "家庭共享"}
        </small>
        <h1>{r.title}</h1>
        <small>
          <Avatar member={data.members.find((m) => m.id === r.created_by)} />{" "}
          建立者 {who(r.created_by)} · {stamp(r.created_at)}
          {r.updated_at !== r.created_at
            ? " · " +
              (lastEditor ? who(lastEditor) : "") +
              " 更新 " +
              stamp(r.updated_at)
            : ""}
        </small>
        {r.start_date && (
          <p className="date-chip">
            {r.start_date.replaceAll("-", "/")}
            {r.end_date ? " — " + r.end_date.replaceAll("-", "/") : ""}
          </p>
        )}
        <Rich s={r.body} />
        {fields[r.kind]
          .filter(([k]) => r.details[k])
          .map(([k, l, type]) => (
            <div className="fact" key={k}>
              <small>{l}</small>
              {type === "url" && safeUrl(r.details[k]) ? (
                <a
                  href={safeUrl(r.details[k])}
                  rel="noreferrer"
                  target="_blank"
                >
                  開啟連結 <Link2 size={13} />
                </a>
              ) : (
                String(r.details[k])
              )}
            </div>
          ))}
        {Array.isArray(r.details.assignees) && (
          <p>
            {r.kind === "task" || r.kind === "shopping" ? "負責人" : "參與成員"}{" "}
            · {r.details.assignees.map(who).join("、")}
          </p>
        )}
        {r.completed_at && (
          <p>
            已完成 · {who(r.completed_by)} · {stamp(r.completed_at)}
          </p>
        )}
        <div className="photos">
          {data.images
            .filter((a) => a.record_id === id)
            .map((a) => (
              <Photo name={a.path} alt={r.title} key={a.id} zoom />
            ))}
        </div>
        <div className="actions">
          {writable && owned && (
            <button onClick={() => edit({ kind: r.kind, row: r })}>
              <Edit3 size={15} />
              編輯
            </button>
          )}
          {r.kind === "discussion" && (
            <button
              onClick={() =>
                run(() =>
                  rpc("mark_record", {
                    rid: id,
                    mark: "bookmark",
                    enabled: !book,
                  }),
                )
              }
            >
              <Bookmark size={15} />
              {book ? "取消收藏" : "收藏文章"}
            </button>
          )}
          {["discussion", "event", "trip"].includes(r.kind) && (
            <a
              className="button"
              target="_blank"
              rel="noreferrer"
              href={
                "https://social-plugins.line.me/lineit/share?url=" +
                encodeURIComponent(location.origin + base + "#/item/" + id)
              }
            >
              <Share2 size={15} />
              LINE 分享
            </a>
          )}
          {writable && ["task", "shopping", "item"].includes(r.kind) && (
            <button
              onClick={async () => {
                if (await action(r.completed_at ? "reopen" : "complete"))
                  setUndoUntil(r.completed_at ? 0 : Date.now() + 7000);
              }}
            >
              {r.completed_at
                ? undoUntil
                  ? "剛剛已完成 · 復原"
                  : "復原完成狀態"
                : r.kind === "shopping"
                  ? "已購買"
                  : "標記完成"}
            </button>
          )}
          {owned && !r.deleted_at && (
            <details className="detail-more">
              <summary aria-label="更多項目操作" title="更多項目操作">
                <Ellipsis size={22} aria-hidden="true" />
              </summary>
              <div className="detail-more-menu">
                <button type="button" onClick={(e) => {
                  const menu = e.currentTarget.closest("details");
                  if (menu) menu.open = false;
                  void action(r.archived_at ? "unarchive" : "archive");
                }}>
                  <Archive size={17} />{r.archived_at ? "取消封存" : "封存"}
                </button>
                <button type="button" className="detail-delete" onClick={(e) => {
                  const menu = e.currentTarget.closest("details");
                  if (menu) menu.open = false;
                  if (confirm("移到最近刪除？30 天內可還原。")) void action("delete");
                }}>
                  <Trash2 size={17} />刪除
                </button>
              </div>
            </details>
          )}
        </div>
        {r.kind === "discussion" &&
          r.category === "家庭公告" &&
          readCount !== null && <small>{readCount} 人已讀公告</small>}
      </article>
      {r.parent_id || r.source_id ? (
        <div className="chips">
          {[...new Set([r.parent_id, r.source_id].filter(Boolean))].map((k) => (
            <button key={k} onClick={() => path("item/" + k)}>
              <Link2 size={14} />
              {data.rows.find((x) => x.id === k)?.title || "來源"}
            </button>
          ))}
        </div>
      ) : null}
      {writable && (
        <>
          {r.kind === "discussion" && r.details.conclusion && (
            <Card title="討論結論">
              <Rich s={String(r.details.conclusion)} />
            </Card>
          )}
          {r.kind === "discussion" &&
            data.polls.some((p) => p.record_id === id) && <Voting row={r} />}
          {r.kind === "event" && (
            <Card title="出席確認">
              <div className="chips">
                {["參加", "不參加", "尚未確認"].map((s) => (
                  <button
                    key={s}
                    className={
                      likes.some((x) => x.owner === me.id && x.value === s)
                        ? "selected"
                        : ""
                    }
                    onClick={() =>
                      run(() =>
                        rpc("respond", { rid: id, mode: "rsvp", answer: s }),
                      )
                    }
                  >
                    {s}
                  </button>
                ))}
              </div>
              <small>
                {data.members
                  .filter((m) => m.active)
                  .map(
                    (m) =>
                      m.nickname +
                      " · " +
                      (likes.find((x) => x.kind === "rsvp" && x.owner === m.id)
                        ?.value || "尚未確認"),
                  )
                  .join("　")}
              </small>
              {(r.details.repeat ||
                ["生日", "週年紀念日"].includes(String(r.details.type))) && (
                <div className="formgrid">
                  <label>
                    調整單次活動的原定日期
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => pick(e.target.value)}
                    />
                  </label>
                  <button
                    disabled={!date}
                    onClick={() =>
                      edit({
                        kind: "exception",
                        seed: {
                          title: r.title,
                          parent_id: id,
                          start_date: date,
                          details: {
                            ...r.details,
                            original: date,
                            repeat: "不重複",
                            type: "一般活動",
                          },
                        },
                      })
                    }
                  >
                    編輯這一次
                  </button>
                </div>
              )}
            </Card>
          )}
          {["discussion", "comment", "candidate"].includes(r.kind) && (
            <div className="reactions">
              {["👍", "❤️", "🎉"].map((x) => (
                <button
                  key={x}
                  onClick={() =>
                    run(() =>
                      rpc("respond", { rid: id, mode: "reaction", answer: x }),
                    )
                  }
                >
                  {x} {likes.filter((v) => v.value === x).length}
                </button>
              ))}
            </div>
          )}
          {childKinds[r.kind]?.map((k) => {
            const ch = children.filter((x) => x.kind === k);
            return (
              <Card
                key={k}
                title={
                  (k === "item" && r.kind === "task" ? "子任務" : labels[k]) +
                  " · " +
                  ch.length
                }
              >
                {ch.length > 0 &&
                  (k === "comment" ? (
                    ch
                      .sort((a, b) => a.created_at.localeCompare(b.created_at))
                      .map((c) => (
                        <div key={c.id} className="comment">
                          <small>
                            <Avatar
                              member={data.members.find(
                                (m) => m.id === c.created_by,
                              )}
                            />{" "}
                            {who(c.created_by)} · {stamp(c.created_at)}
                          </small>
                          {c.details.quote && (
                            <blockquote>{String(c.details.quote)}</blockquote>
                          )}
                          <Rich s={c.body} />
                          <div className="photos">
                            {data.images
                              .filter((i) => i.record_id === c.id)
                              .map((i) => (
                                <Photo key={i.id} name={i.path} zoom />
                              ))}
                          </div>
                          <div className="actions">
                            <button
                              onClick={() => {
                                setQuote(c);
                                document
                                  .getElementById("inline-reply")
                                  ?.focus();
                              }}
                            >
                              回覆
                            </button>
                            <details>
                              <summary aria-label="更多留言操作">⋯</summary>
                              <button onClick={() => path("item/" + c.id)}>
                                留言詳情
                              </button>
                            </details>
                          </div>
                        </div>
                      ))
                  ) : (
                    <>
                      {["item", "task", "shopping"].includes(k) && (
                        <progress
                          max={ch.length}
                          value={ch.filter((x) => x.completed_at).length}
                        />
                      )}
                      {k === "stop" ? (
                        Object.entries(
                          ch.reduce<Record<string, Entry[]>>((days, x) => {
                            (days[String(x.details.day || "1")] ||= []).push(x);
                            return days;
                          }, {}),
                        )
                          .sort(([a], [b]) => Number(a) - Number(b))
                          .map(([n, group]) => (
                            <section key={n}>
                              <h3>Day {n}</h3>
                              <Rows rows={group || []} />
                            </section>
                          ))
                      ) : (
                        <Rows
                          rows={ch}
                          check={["item", "task", "shopping"].includes(k)}
                        />
                      )}
                      {["item", "stop"].includes(k) && ch.length > 1 && (
                        <details>
                          <summary>調整排序</summary>
                          {ch.map((x, i) => (
                            <div
                              className="orderrow"
                              draggable
                              key={x.id}
                              onDragStart={(e) =>
                                e.dataTransfer.setData("text/plain", x.id)
                              }
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) => {
                                e.preventDefault();
                                const item =
                                  e.dataTransfer.getData("text/plain");
                                if (ch.some((c) => c.id === item))
                                  run(() =>
                                    rpc("move_item", {
                                      rid: item,
                                      anchor: x.id,
                                    }),
                                  );
                              }}
                            >
                              {x.title}{" "}
                              <button
                                disabled={i === 0}
                                onClick={() =>
                                  run(() =>
                                    rpc("move_item", {
                                      rid: x.id,
                                      anchor: ch[i - 1].id,
                                    }),
                                  )
                                }
                              >
                                上移
                              </button>
                              <button
                                disabled={i === ch.length - 1}
                                onClick={() =>
                                  run(() =>
                                    rpc("move_item", {
                                      rid: ch[i + 1].id,
                                      anchor: x.id,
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
                    </>
                  ))}
                {k === "comment" && (
                  <form
                    className="formgrid"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (sending || !reply.trim()) return;
                      setSending(true);
                      try {
                        if (
                          await run(() =>
                            write({
                              kind: "comment",
                              parent_id: id,
                              title: reply.trim().slice(0, 120),
                              body: reply.trim(),
                              details: quote
                                ? {
                                    quote: quote.body.slice(0, 180),
                                    replyTo: quote.id,
                                  }
                                : {},
                            }),
                          )
                        ) {
                          setReply("");
                          setQuote(null);
                        }
                      } finally {
                        setSending(false);
                      }
                    }}
                  >
                    {quote && (
                      <small>
                        回覆 {who(quote.created_by)} · {quote.body.slice(0, 60)}{" "}
                        <button type="button" onClick={() => setQuote(null)}>
                          取消引用
                        </button>
                      </small>
                    )}
                    <textarea
                      id="inline-reply"
                      aria-label="留言"
                      placeholder="寫下你的留言…"
                      value={reply}
                      disabled={sending}
                      onChange={(e) => setReply(e.target.value)}
                    />
                    <button disabled={sending || !reply.trim()}>
                      {sending ? "傳送中…" : "送出留言"}
                    </button>
                  </form>
                )}
                <button
                  className="text-btn"
                  onClick={() =>
                    edit({
                      kind: k,
                      seed: { parent_id: id, position: ch.length + 1 },
                    })
                  }
                >
                  <Plus size={16} />
                  {k === "comment" ? "附圖或進階留言" : "新增" + labels[k]}
                </button>
              </Card>
            );
          })}
          {r.kind === "discussion" && (
            <details className="panel">
              <summary>討論工具</summary>
              <div className="discussion-tools">
                {owned && r.category !== "家庭公告" && (
                  <button
                    onClick={() =>
                      run(() =>
                        write({ ...r, category: "家庭公告" }, r.version).then(
                          () => {},
                        ),
                      )
                    }
                  >
                    將此討論設為公告
                  </button>
                )}
                {conclude ? (
                  <form
                    className="formgrid"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const d = new FormData(e.currentTarget);
                      if (
                        await run(() =>
                          rpc("write_record", {
                            rid: id,
                            expected: r.version,
                            operation: "conclusion",
                            payload: {
                              conclusion: d.get("text"),
                              status: d.get("status"),
                            },
                          }),
                        )
                      )
                        open(false);
                    }}
                  >
                    <textarea
                      name="text"
                      defaultValue={String(r.details.conclusion || "")}
                    />
                    <select name="status" defaultValue={r.status}>
                      {["討論中", "待決定", "已決定", "已結案"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                    <button>儲存結論</button>
                  </form>
                ) : (
                  <button onClick={() => open(true)}>整理結論與討論狀態</button>
                )}
                <div className="chips">
                  {(["task", "event", "trip"] as const).map((k) => (
                    <button key={k} onClick={() => from(k)}>
                      建立關聯{labels[k]}
                    </button>
                  ))}
                </div>
                {!data.polls.some((p) => p.record_id === id) && (
                  <Voting row={r} />
                )}
              </div>
            </details>
          )}
          {["collection", "candidate", "event"].includes(r.kind) && (
            <details className="panel">
              <summary>建立關聯項目</summary>
              <div className="chips">
                {(r.kind === "discussion"
                  ? ["task", "event", "trip"]
                  : r.kind === "collection"
                    ? ["shopping", "discussion", "event"]
                    : r.kind === "candidate"
                      ? ["stop"]
                      : ["task"]
                ).map((k) => (
                  <button key={k} onClick={() => from(k as Kind)}>
                    {labels[k as Kind]}
                  </button>
                ))}
              </div>
              {r.kind === "collection" && (
                <div className="actions">
                  <select
                    aria-label="選擇旅遊專案"
                    value={target}
                    onChange={(e) => choose(e.target.value)}
                  >
                    <option value="">選擇旅遊專案</option>
                    {active
                      .filter((x) => x.kind === "trip")
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                  </select>
                  <button disabled={!target} onClick={() => from("candidate")}>
                    加入候選
                  </button>
                  <button disabled={!target} onClick={() => from("stop")}>
                    加入行程
                  </button>
                </div>
              )}
            </details>
          )}
        </>
      )}
      {!writable &&
        !r.deleted_at &&
        data.rows.some((x) => x.parent_id === id && !x.deleted_at) && (
          <Card title="封存內容">
            <Rows
              rows={data.rows.filter(
                (x) => x.parent_id === id && !x.deleted_at,
              )}
            />
          </Card>
        )}
      {related.length > 0 && (
        <Card title="從這裡建立">
          <Rows rows={related} />
        </Card>
      )}
      {["trip", "list"].includes(r.kind) && !r.deleted_at && (
        <Card title="複製範本">
          {!clone ? (
            <button onClick={() => copy(true)}>複製{labels[r.kind]}</button>
          ) : (
            <div className="formgrid">
              {r.kind === "trip" && (
                <>
                  <label className="inline">
                    <input
                      type="checkbox"
                      checked={candidate}
                      onChange={(e) => withCandidate(e.target.checked)}
                    />
                    包含候選地點
                  </label>
                  <label className="inline">
                    <input
                      type="checkbox"
                      checked={prep}
                      onChange={(e) => withPrep(e.target.checked)}
                    />
                    包含準備待辦與清單
                  </label>
                </>
              )}
              <button
                onClick={() =>
                  run(async () => {
                    const newId = await rpc<string>("clone_plan", {
                      rid: id,
                      copy_candidates: candidate,
                      copy_prep: prep,
                    });
                    path("item/" + newId);
                  })
                }
              >
                確認建立副本
              </button>
            </div>
          )}
        </Card>
      )}
      <details className="panel">
        <summary>管理與編輯歷史</summary>
        <div className="actions">
          {r.kind === "discussion" && writable && (
            <button onClick={() => action("pin")}>
              {r.pinned ? "取消置頂" : "置頂"}
            </button>
          )}
          {r.deleted_at && (
            <small>
              刪除於 {stamp(r.deleted_at)} · {who(r.deleted_by)} · 保留 30 天
            </small>
          )}
          {me.role === "admin" &&
            r.deleted_at &&
            Date.now() - Date.parse(r.deleted_at) >= 30 * 86400000 && (
              <button
                onClick={() => {
                  if (
                    confirm(
                      "永久刪除此項目與其子項目？這個操作無法在 App 中還原。",
                    )
                  )
                    run(async () => {
                      await rpc("purge_record", { rid: id });
                      path("trash");
                    });
                }}
              >
                永久刪除
              </button>
            )}
          {owned &&
            (!r.deleted_at ? (
              <>
                <button
                  onClick={() =>
                    action(r.archived_at ? "unarchive" : "archive")
                  }
                >
                  {r.archived_at ? "取消封存" : "封存"}
                </button>
                <button
                  onClick={() => {
                    if (confirm("移到最近刪除？30 天內可還原。"))
                      action("delete");
                  }}
                >
                  刪除
                </button>
              </>
            ) : (
              <button onClick={() => action("restore")}>從最近刪除還原</button>
            ))}
          <button
            onClick={() =>
              table<any>("revisions", "id", ["record_id", id])
                .then((a) => history(a.reverse()))
                .catch((e) => message(e.message))
            }
          >
            查看版本
          </button>
        </div>
        {revisions?.map((v) => (
          <details key={v.id}>
            <summary>
              {stamp(v.at)} · {who(v.actor)} · {v.action}
            </summary>
            <pre>
              {JSON.stringify(
                { 修改前: v.before_value, 修改後: v.after_value },
                null,
                2,
              )}
            </pre>
          </details>
        ))}
      </details>
    </>
  );
}
