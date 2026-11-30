import { useEffect, useRef, useState } from "react";
import { ChevronDown, ImagePlus, X } from "lucide-react";
import { useHub, readable, type EditorSeed } from "./context";
import {
  labels,
  choices,
  path,
  type Input,
  type Details,
  type Entry,
} from "./types";
import { fields, hasDates, hasEnd, hasMembers } from "./fields";
import { write, checked } from "./data";
import { cached } from "./cache";
import { upload } from "./media";
import {
  ComposePoll,
  emptyPoll,
  serializePoll,
  type PollDraft,
} from "./ComposePoll";
import { safeUrl, today, sb, rpc } from "./client";
export default function Editor({
  config,
  close,
}: {
  config: EditorSeed;
  close: () => void;
}) {
  const { data, me, online, reload, message } = useHub(),
    { kind, row, seed } = config;
  const draftKey =
    "editor/" +
    kind +
    "/" +
    (row?.id ||
      seed?.parent_id ||
      seed?.source_id ||
      (seed?.category === "家庭公告" ? "announcement" : "new"));
  const [f, set] = useState<Input>({
      ...{
        kind,
        title: "",
        body: "",
        category: kind === "discussion" ? "一般討論" : "",
        status: choices[kind]?.[0] || "",
        details: {},
        start_date: kind === "event" ? today() : null,
      },
      ...seed,
      ...row,
    }),
    [files, select] = useState<File[]>([]),
    [error, fail] = useState(""),
    [busy, working] = useState(false),
    [loaded, ready] = useState(false),
    [progress, report] = useState(""),
    [draftVersion, version] = useState(row?.version || 0);
  const [poll, setPoll] = useState<PollDraft | null>(null);
  const initial = useRef(JSON.stringify(f));
  const saved = useRef<string | null>(null),
    key = useRef(crypto.randomUUID()),
    form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    let alive = true;
    cached<{ form: Input; version: number; poll?: PollDraft }>(me.id, draftKey)
      .then((d) => {
        if (
          alive &&
          d?.form &&
          (JSON.stringify(d.form) !== initial.current || d.poll)
        ) {
          set(d.form);
          setPoll(d.poll || null);
          version(d.version);
          report("草稿");
        }
      })
      .catch(() => {})
      .finally(() => {
        if (alive) ready(true);
      });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (loaded && !saved.current)
      void cached(
        me.id,
        draftKey,
        JSON.stringify(f) === initial.current && !poll
          ? null
          : {
              form: f,
              version: draftVersion,
              poll,
            },
      ).catch(() => {});
  }, [f, loaded, draftVersion, poll]);
  const val = (k: keyof Input, v: unknown) => set((s) => ({ ...s, [k]: v })),
    detail = (k: string, v: string | string[]) =>
      val("details", { ...f.details, [k]: v });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    working(true);
    fail("");
    try {
      if (!online) throw Error("已在本機保存草稿，連線後即可送出。");
      let title = f.title?.trim();
      if (!title && kind === "collection" && safeUrl(f.details?.url))
        title = new URL(String(f.details?.url)).hostname;
      if (kind === "comment") title = (f.body || "").slice(0, 120);
      if (!title) throw Error("請填寫名稱或收藏網址");
      if (kind === "discussion" && !f.body?.trim())
        throw Error("請填寫討論內容");
      if (f.end_date && f.start_date && f.end_date < f.start_date)
        throw Error("結束日期早於開始日期");
      if (
        f.details?.until &&
        f.start_date &&
        String(f.details.until) < f.start_date
      )
        throw Error("重複結束日期早於開始日期");
      if (!saved.current) {
        const payload = { ...f, id: row?.id || key.current, title };
        const r =
          poll && !row && kind === "discussion"
            ? await rpc<Entry>("publish_discussion", {
                rid: key.current,
                payload,
                poll: serializePoll(poll),
              })
            : await write(payload, draftVersion);
        saved.current = r.id;
      }
      for (let i = 0; i < files.length; i++) {
        await upload(files[i], saved.current, "content", (n) =>
          report(files[i].name + " · " + n + "%"),
        );
        select(files.slice(i + 1));
      }
      await cached(me.id, draftKey, null);
      if (kind === "discussion")
        await checked(
          sb.from("drafts").delete().eq("owner", me.id).eq("key", draftKey),
        );
      await reload();
      close();
      path("item/" + (kind === "comment" ? f.parent_id : saved.current));
    } catch (e) {
      fail(readable(e));
    } finally {
      working(false);
    }
  }
  const cats = data.categories.filter((c) => c.scope === kind && !c.archived);
  const parent = data.rows.find(
    (r) => r.id === f.parent_id || r.id === f.source_id,
  );
  const fieldDetails = f.details || ({} as Details);
  return (
    <div className="scrim">
      <form
        ref={form}
        onSubmit={submit}
        className="modal editor"
        role="dialog"
        aria-modal="true"
        aria-label={labels[kind]}
      >
        <header>
          <div>
            <small>{parent ? "關聯 · " + parent.title : "家庭共享"}</small>
            <h2>
              {row ? "編輯" : "新增"}
              {labels[kind]}
            </h2>
          </div>
          <button
            type="button"
            className="icon"
            disabled={busy}
            onClick={close}
            aria-label="關閉"
          >
            <X />
          </button>
        </header>
        <fieldset disabled={busy || !!saved.current}>
          <div className="formgrid">
            {kind !== "comment" && (
              <label>
                名稱
                <input
                  autoFocus
                  maxLength={300}
                  required={kind !== "collection"}
                  value={f.title || ""}
                  onChange={(e) => val("title", e.target.value)}
                  placeholder={
                    kind === "discussion"
                      ? "想和家人討論什麼？"
                      : "輸入" + labels[kind] + "名稱"
                  }
                />
              </label>
            )}
            {kind === "collection" && (
              <label>
                收藏網址
                <input
                  type="url"
                  placeholder="https://"
                  value={fieldDetails.url || ""}
                  onChange={(e) => detail("url", e.target.value)}
                />
              </label>
            )}
            {["discussion", "comment"].includes(kind) && (
              <label>
                內容
                <textarea
                  required
                  rows={5}
                  maxLength={64000}
                  value={f.body || ""}
                  onChange={(e) => val("body", e.target.value)}
                  placeholder="寫下想分享的內容…"
                />
              </label>
            )}
            {kind === "discussion" && f.category === "家庭公告" && (
              <label>
                公告顯示至（選填）
                <input
                  type="date"
                  value={String(f.details?.announcementUntil || "")}
                  onChange={(e) => detail("announcementUntil", e.target.value)}
                />
              </label>
            )}
            {kind === "comment" && (
              <div className="actions">
                {data.members
                  .filter((m) => m.active && m.id !== me.id)
                  .map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        val("body", (f.body || "") + " @" + m.nickname + " ")
                      }
                    >
                      @{m.nickname}
                    </button>
                  ))}
              </div>
            )}
            {kind === "event" && (
              <label>
                活動日期
                <input
                  required
                  type="date"
                  value={f.start_date || ""}
                  onChange={(e) => val("start_date", e.target.value)}
                />
              </label>
            )}
          </div>
          <details className="fold" open={undefined}>
            <summary>
              更多設定與圖片
              <ChevronDown size={17} />
            </summary>
            <div className="formgrid">
              {!["discussion", "comment"].includes(kind) && (
                <label>
                  說明或備註
                  <textarea
                    rows={3}
                    value={f.body || ""}
                    onChange={(e) => val("body", e.target.value)}
                  />
                </label>
              )}
              {cats.length > 0 && (
                <label>
                  分類
                  <select
                    value={f.category || ""}
                    onChange={(e) => val("category", e.target.value)}
                  >
                    <option value="">未分類</option>
                    {cats.map((c) => (
                      <option key={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>
              )}
              {kind === "task" && (
                <label>
                  分類
                  <input
                    value={f.category || ""}
                    onChange={(e) => val("category", e.target.value)}
                  />
                </label>
              )}
              {choices[kind] && (
                <label>
                  狀態
                  <select
                    value={f.status}
                    onChange={(e) => val("status", e.target.value)}
                  >
                    {choices[kind]?.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              )}
              {hasDates(kind) && kind !== "event" && (
                <label>
                  {["task", "shopping"].includes(kind)
                    ? "截止日期"
                    : kind === "stay"
                      ? "入住日期"
                      : "開始日期"}
                  <input
                    type="date"
                    value={f.start_date || ""}
                    onChange={(e) => val("start_date", e.target.value)}
                  />
                </label>
              )}
              {hasEnd(kind) && (
                <label>
                  {kind === "stay" ? "退房日期" : "結束日期"}
                  <input
                    type="date"
                    min={f.start_date || ""}
                    value={f.end_date || ""}
                    onChange={(e) => val("end_date", e.target.value)}
                  />
                </label>
              )}
              {fields[kind]
                .filter(([k]) => !(kind === "collection" && k === "url"))
                .map(([k, l, type, opts]) => (
                  <label key={k}>
                    {l}
                    {type === "select" ? (
                      <select
                        value={fieldDetails[k] || ""}
                        onChange={(e) => detail(k, e.target.value)}
                      >
                        <option value="">選擇</option>
                        {opts?.map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={type}
                        min={
                          type === "number"
                            ? k === "reminder"
                              ? 0
                              : 1
                            : undefined
                        }
                        value={fieldDetails[k] || ""}
                        onChange={(e) => detail(k, e.target.value)}
                      />
                    )}
                  </label>
                ))}
              {hasMembers(kind) && (
                <div>
                  <small>
                    {["task", "shopping"].includes(kind)
                      ? "負責人"
                      : "參與成員"}
                  </small>
                  <div className="chips">
                    {data.members
                      .filter((m) => m.active)
                      .map((m) => {
                        const a = (fieldDetails.assignees || []) as string[];
                        return (
                          <button
                            type="button"
                            key={m.id}
                            className={a.includes(m.id) ? "selected" : ""}
                            onClick={() =>
                              detail(
                                "assignees",
                                a.includes(m.id)
                                  ? a.filter((x) => x !== m.id)
                                  : [...a, m.id],
                              )
                            }
                          >
                            {m.nickname}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}{" "}
              {kind === "discussion" && !row && (
                <>
                  <label className="inline">
                    <input
                      type="checkbox"
                      checked={!!poll}
                      onChange={(e) =>
                        setPoll(e.target.checked ? { ...emptyPoll } : null)
                      }
                    />
                    附加投票或日期共識
                  </label>
                  {poll && <ComposePoll p={poll} set={setPoll} />}
                </>
              )}
              {["discussion", "comment"].includes(kind) && (
                <button
                  type="button"
                  onClick={() => val("body", (f.body || "") + " **重點文字** ")}
                >
                  插入粗體文字
                </button>
              )}
              {kind === "discussion" && (
                <div className="actions">
                  <button
                    type="button"
                    disabled={!online}
                    onClick={async () => {
                      try {
                        await checked(
                          sb.from("drafts").upsert({
                            owner: me.id,
                            key: draftKey,
                            value: { form: f, version: draftVersion, poll },
                          }),
                        );
                        message("私人草稿已同步");
                      } catch (e) {
                        fail(readable(e));
                      }
                    }}
                  >
                    同步私人草稿
                  </button>
                  <button
                    type="button"
                    disabled={!online}
                    onClick={async () => {
                      const { data, error } = await sb
                        .from("drafts")
                        .select("value")
                        .eq("owner", me.id)
                        .eq("key", draftKey)
                        .maybeSingle();
                      if (error) fail(error.message);
                      else if (!data) message("尚無雲端草稿");
                      else if (confirm("以雲端草稿取代目前表單？")) {
                        set(data.value.form);
                        version(data.value.version);
                        setPoll(data.value.poll || null);
                      }
                    }}
                  >
                    讀取雲端草稿
                  </button>
                </div>
              )}
              <label className="file">
                <ImagePlus />
                選擇圖片
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) =>
                    select(
                      Array.from(e.target.files || []).slice(
                        0,
                        kind === "discussion" ? 6 : 3,
                      ),
                    )
                  }
                />
              </label>
              {files.length > 0 && <small>已選 {files.length} 張</small>}
            </div>
          </details>
        </fieldset>
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
        {error.includes("其他家人") && row && (
          <button
            type="button"
            onClick={async () => {
              await reload();
              const { data: latest } = await sb
                .from("records")
                .select("*")
                .eq("id", row.id)
                .single();
              if (
                latest &&
                confirm(
                  "最新內容：" +
                    latest.title +
                    "\n" +
                    latest.body +
                    "\n\n保留目前草稿，改以這個版本繼續編輯？",
                )
              ) {
                version(latest.version);
                fail("請核對欄位後再儲存");
              }
            }}
          >
            比較最新版本
          </button>
        )}
        <footer>
          <small>{progress || "草稿儲存在此裝置"}</small>
          <button type="submit" className="primary" disabled={busy || !loaded}>
            {busy
              ? "儲存中…"
              : saved.current
                ? "重試附件"
                : "儲存" + labels[kind]}
          </button>
        </footer>
      </form>
    </div>
  );
}
