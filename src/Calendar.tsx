import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useHub } from "./context";
import { today } from "./client";
import { live, path } from "./types";
import { Heading, Empty, Card } from "./components";
import { onDay, shift } from "./calendarLogic";
export default function Calendar() {
  const { data, edit } = useHub(),
    [chosen, pick] = useState(today()),
    [month, setMonth] = useState(today().slice(0, 7) + "-01"),
    [filter, setFilter] = useState("");
  const rows = live(data.rows),
    first = shift(month, -new Date(month + "T12:00Z").getUTCDay()),
    days = Array.from({ length: 42 }, (_, i) => shift(first, i));
  const get = (day: string) =>
    onDay(rows, data.polls, day).filter(
      (o) =>
        !filter ||
        filter ===
          (["一般活動", "exception"].includes(o.kind) ? "event" : o.kind),
    );
  function move(n: number) {
    const d = new Date(month + "T12:00Z");
    d.setUTCMonth(d.getUTCMonth() + n);
    setMonth(d.toISOString().slice(0, 10));
  }
  const list = (day: string) =>
    get(day).map((o) => (
      <button
        className="agenda-row"
        key={o.kind + o.id}
        onClick={() => path("item/" + o.id)}
      >
        <time>{o.time}</time>
        <strong>{o.title}</strong>
        <small>
          {(
            {
              task: "待辦",
              trip: "旅遊",
              event: "活動",
              exception: "活動",
            } as Record<string, string>
          )[o.kind] || o.kind}
        </small>
      </button>
    ));
  return (
    <>
      <Heading
        title="家庭行事曆"
        eyebrow="FAMILY CALENDAR"
        action={
          <button
            className="primary"
            onClick={() =>
              edit({ kind: "event", seed: { start_date: chosen } })
            }
          >
            <Plus size={16} />
            活動
          </button>
        }
      />
      <div className="toolbar">
        <select
          aria-label="活動篩選"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">所有類型</option>
          {Object.entries({
            event: "家庭活動",
            生日: "生日",
            週年紀念日: "週年紀念日",
            重要日期: "重要日期",
            task: "待辦截止",
            trip: "已確認旅遊",
            ...(data.polls.some((p) => p.deadline)
              ? { 投票截止: "投票截止" }
              : {}),
          }).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <>
        <section className="panel">
          <header>
            <h2>
              {month.slice(0, 4)} 年 {Number(month.slice(5, 7))} 月
            </h2>
            <div className="actions">
              <button aria-label="上個月" onClick={() => move(-1)}>
                <ChevronLeft size={16} />
              </button>
              <button
                onClick={() => {
                  setMonth(today().slice(0, 7) + "-01");
                  pick(today());
                }}
              >
                今天
              </button>
              <button aria-label="下個月" onClick={() => move(1)}>
                <ChevronRight size={16} />
              </button>
            </div>
          </header>
          <div className="month">
            {"日一二三四五六".split("").map((d) => (
              <small key={d}>{d}</small>
            ))}
            {days.map((d) => {
              const events = get(d);
              return (
                <button
                  key={d}
                  onClick={() => pick(d)}
                  aria-label={[d, ...events.map((o) => o.title)].join(" ")}
                  className={
                    (d === today() ? "today " : "") +
                    (d === chosen ? "chosen " : "") +
                    (d.slice(0, 7) !== month.slice(0, 7) ? "outside" : "")
                  }
                >
                  <strong>{Number(d.slice(-2))}</strong>
                  <span className="day-events">
                    {events.slice(0, 2).map((o) => (
                      <span
                        className={"day-event " + o.kind}
                        key={o.id + o.kind}
                      >
                        {o.title}
                      </span>
                    ))}
                    {events.length > 2 && <small>＋{events.length - 2}</small>}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
        <Card title={chosen.replaceAll("-", "/")}>
          {list(chosen).length ? list(chosen) : <Empty>這一天尚無安排</Empty>}
        </Card>
      </>
      <Card title="近期活動 · 未來 90 天">
        {Array.from({ length: 90 }, (_, i) => shift(today(), i))
          .filter((d) => get(d).length)
          .map((d) => (
            <div key={d}>
              <h3>{d.replaceAll("-", "/")}</h3>
              {list(d)}
            </div>
          ))}
        {!Array.from(
          { length: 90 },
          (_, i) => get(shift(today(), i)).length,
        ).some(Boolean) && <Empty>近期沒有活動</Empty>}
      </Card>
    </>
  );
}
