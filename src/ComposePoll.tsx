export interface PollDraft {
  title: string;
  mode: string;
  description: string;
  options: string;
  end: string;
  changeable: boolean;
}
export const emptyPoll: PollDraft = {
  title: "",
  mode: "single",
  description: "",
  options: "",
  end: "",
  changeable: true,
};
export function serializePoll(p: PollDraft) {
  return {
    title: p.title,
    description: p.description,
    mode: p.mode,
    options: p.options
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
    changeable: p.changeable,
    deadline: p.end ? new Date(p.end + "+08:00").toISOString() : null,
  };
}
export function ComposePoll({
  p,
  set,
}: {
  p: PollDraft;
  set: (p: PollDraft) => void;
}) {
  return (
    <div className="formgrid">
      <label>
        投票標題
        <input
          required
          value={p.title}
          onChange={(e) => set({ ...p, title: e.target.value })}
        />
      </label>
      <label>
        類型
        <select
          value={p.mode}
          onChange={(e) => set({ ...p, mode: e.target.value })}
        >
          <option value="single">單選</option>
          <option value="multi">複選</option>
          <option value="date">日期共識</option>
        </select>
      </label>
      <label>
        {p.mode === "date" ? "候選日期（每行 YYYY-MM-DD）" : "選項（每行一項）"}
        <textarea
          required
          rows={3}
          value={p.options}
          onChange={(e) => set({ ...p, options: e.target.value })}
        />
      </label>
      <label>
        投票說明
        <input
          value={p.description}
          onChange={(e) => set({ ...p, description: e.target.value })}
        />
      </label>
      <label>
        截止（台北時間）
        <input
          type="datetime-local"
          value={p.end}
          onChange={(e) => set({ ...p, end: e.target.value })}
        />
      </label>
      <label className="inline">
        <input
          type="checkbox"
          checked={p.changeable}
          onChange={(e) => set({ ...p, changeable: e.target.checked })}
        />
        允許修改選票
      </label>
    </div>
  );
}
