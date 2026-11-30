import { renderToStaticMarkup } from "react-dom/server";
import { HouseholdScreen } from "../src/Workspace";
import type { Entry, Snapshot, Kind } from "../src/types";
const ids = [
  "10000000-0000-4000-8000-000000000001",
  "10000000-0000-4000-8000-000000000002",
];
export function fixture(route = "home") {
  const at = new Date().toISOString(),
    day = at.slice(0, 10);
  const members = ids.map((id, i) => ({
    id,
    role: i ? "member" : "admin",
    active: true,
    nickname: i ? "家人乙" : "家人甲",
    color: i ? "#64796d" : "#995d43",
    avatar: null,
  }));
  const entry = (
    kind: Kind,
    title: string,
    category = "",
    details = {},
  ): Entry => ({
    id: crypto.randomUUID(),
    kind,
    title,
    body: "",
    category,
    created_at: at,
    updated_at: at,
    activity_at: at,
    created_by: ids[0],
    status: "",
    start_date: null,
    end_date: null,
    parent_id: null,
    source_id: null,
    details,
    position: 0,
    pinned: false,
    completed_at: null,
    completed_by: null,
    deleted_at: null,
    deleted_by: null,
    archived_at: null,
    version: 1,
  });
  const rows = [
    entry("discussion", "週末聚餐，來選一道想吃的菜", "一般討論"),
    entry("discussion", "下次旅行想去的地方", "旅遊規劃"),
    entry("task", "確認週末聚餐人數"),
    entry("shopping", "燕麥片", "超市採買"),
    { ...entry("event", "一起吃晚餐"), start_date: day },
    entry("trip", "春日小旅行"),
  ];
  const data: Snapshot = {
    rows,
    members,
    marks: [],
    categories: [],
    home: { name: "Family Hub", symbol: "家", cover: null, last_backup: null },
    prefs: {},
    polls: [],
    votes: [],
    responses: [],
    notices: [],
    images: [],
  };
  return (
    <HouseholdScreen
      data={data}
      me={members[0]}
      online
      sync="隔離預覽"
      reload={async () => {}}
      run={async () => false}
      logout={async () => {}}
      route={route === "discussion" ? "item/" + rows[0].id : route}
      err=""
      message={() => {}}
    />
  );
}

export function markup(route = "home") {
  return renderToStaticMarkup(fixture(route));
}
