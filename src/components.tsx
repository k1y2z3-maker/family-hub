import { useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  ClipboardList,
  FolderOpen,
  Map,
  MessageCircle,
  ShoppingBasket,
  Star,
  Pin,
} from "lucide-react";
import { useHub } from "./context";
import { labels, path, type Kind, type Entry } from "./types";
import { stamp } from "./client";
import { write } from "./data";
export const icons: Partial<Record<Kind, typeof Map>> = {
  discussion: MessageCircle,
  event: CalendarDays,
  trip: Map,
  shopping: ShoppingBasket,
  task: ClipboardList,
  collection: Star,
  list: ClipboardList,
};
export function Symbol({ kind }: { kind: Kind }) {
  const Icon = icons[kind] || FolderOpen;
  return (
    <span className={"tile-icon " + kind}>
      <Icon size={21} />
    </span>
  );
}
export function Heading({
  title,
  eyebrow,
  action,
}: {
  title: string;
  eyebrow?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
      </div>
      {action}
    </div>
  );
}
export function Empty({
  children = "還沒有項目",
  action,
}: {
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <FolderOpen size={27} />
      <div>{children}</div>
      {action}
    </div>
  );
}
export function Card({
  title,
  to,
  children,
}: {
  title: string;
  to?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="panel">
      <header>
        <h2>{title}</h2>
        {to && (
          <button
            onClick={() => path(to)}
            aria-label={"查看" + title}
            className="icon"
          >
            <ArrowRight size={18} />
          </button>
        )}
      </header>
      {children}
    </section>
  );
}
export function Rows({
  rows,
  check = false,
  limit = 20,
  search,
}: {
  rows: Entry[];
  check?: boolean;
  limit?: number;
  search?: string;
}) {
  const { data, run } = useHub(),
    [count, more] = useState(limit);
  if (!rows.length) return <Empty />;
  return (
    <div className="rows">
      {rows.slice(0, count).map((r) => {
        const who = data.members.find((m) => m.id === r.created_by);
        return (
          <div key={r.id} className={"row " + (r.completed_at ? "done" : "")}>
            {check ? (
              <button
                className={"tick " + (r.completed_at ? "on" : "")}
                aria-label={r.completed_at ? "取消完成" : "標記完成"}
                onClick={() =>
                  run(() =>
                    write(r, r.version, r.completed_at ? "reopen" : "complete"),
                  )
                }
              >
                {r.completed_at && <Check size={16} />}
              </button>
            ) : (
              <Symbol kind={r.kind} />
            )}
            <button className="row-body" onClick={() => path("item/" + r.id)}>
              <strong>
                {r.pinned && <Pin size={14} />} {r.title}
              </strong>
              <small>
                {r.category || labels[r.kind]} ·{" "}
                {r.start_date?.replaceAll("-", "/") ||
                  who?.nickname ||
                  stamp(r.created_at).slice(0, 10)}
                {r.kind === "discussion" &&
                  (() => {
                    const at =
                      data.marks.find(
                        (m) => m.kind === "read" && m.record_id === r.id,
                      )?.at || "";
                    const count = data.rows.filter(
                      (c) =>
                        c.kind === "comment" &&
                        c.parent_id === r.id &&
                        !c.deleted_at &&
                        c.created_at > at,
                    ).length;
                    return at < r.activity_at
                      ? " · 未讀" + (count ? " · " + count + " 則新留言" : "")
                      : "";
                  })()}
                {r.details.quantity ? " · " + r.details.quantity : ""}
              </small>
              {search && (
                <span className="search-result">
                  {(() => {
                    const content = [
                      r.body,
                      r.details.conclusion,
                      r.details.place,
                      r.details.tags,
                    ]
                      .filter(Boolean)
                      .join(" · ");
                    const i = Math.max(
                      0,
                      content.toLowerCase().indexOf(search.toLowerCase()) - 20,
                    );
                    return (i ? "…" : "") + content.slice(i, i + 95);
                  })()}
                </span>
              )}
            </button>
            <ChevronRight size={16} />
          </div>
        );
      })}
      {rows.length > count && (
        <button onClick={() => more(count + limit)}>
          載入更多（剩餘 {rows.length - count}）
        </button>
      )}
    </div>
  );
}
