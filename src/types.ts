export type Kind =
  | "discussion"
  | "comment"
  | "task"
  | "shopping"
  | "list"
  | "item"
  | "event"
  | "exception"
  | "trip"
  | "stop"
  | "candidate"
  | "transport"
  | "stay"
  | "collection";
export type Details = Record<string, string | string[]>;
export interface Entry {
  id: string;
  kind: Kind;
  parent_id: string | null;
  source_id: string | null;
  title: string;
  body: string;
  category: string;
  status: string;
  details: Details;
  start_date: string | null;
  end_date: string | null;
  position: number;
  pinned: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  activity_at: string;
  completed_at: string | null;
  completed_by: string | null;
  archived_at: string | null;
  deleted_at: string | null;
  deleted_by: string | null;
  version: number;
}
export type Input = Partial<Entry> & { kind: Kind };
export interface Member {
  id: string;
  nickname: string;
  color: string;
  avatar: string | null;
  role: string;
  active: boolean;
}
export interface Mark {
  owner: string;
  record_id: string;
  kind: string;
  at: string;
}
export interface Category {
  id: string;
  scope: string;
  name: string;
  position: number;
  archived: boolean;
}
export interface Poll {
  id: string;
  record_id: string;
  title: string;
  description: string;
  mode: string;
  options: string[];
  deadline: string | null;
  changeable: boolean;
}
export interface Vote {
  owner: string;
  poll_id: string;
  choices: number[];
}
export interface Notice {
  dedupe?: string;
  id: string;
  record_id: string | null;
  kind: string;
  at: string;
  seen: boolean;
}
export interface Attachment {
  id: string;
  record_id: string;
  path: string;
  bytes: number;
}
export interface Snapshot {
  rows: Entry[];
  members: Member[];
  marks: Mark[];
  categories: Category[];
  home: {
    name: string;
    symbol: string;
    cover: string | null;
    last_backup: string | null;
  };
  prefs: Record<string, any>;
  polls: Poll[];
  votes: Vote[];
  responses: {
    owner: string;
    record_id: string;
    kind: string;
    value: string;
  }[];
  notices: Notice[];
  images: Attachment[];
}
export const labels: Record<Kind, string> = {
  discussion: "討論",
  comment: "留言",
  task: "待辦事項",
  shopping: "待購商品",
  list: "共享清單",
  item: "清單項目",
  event: "家庭活動",
  exception: "單次活動",
  trip: "旅遊專案",
  stop: "每日行程",
  candidate: "候選地點",
  transport: "交通訂位",
  stay: "住宿",
  collection: "家庭收藏",
};
export const choices: Partial<Record<Kind, string[]>> = {
  discussion: ["討論中", "待決定", "已決定", "已結案"],
  task: ["尚未開始", "進行中"],
  trip: ["構想中", "規劃中", "已確認", "旅遊中", "已結束"],
};
export const path = (page: string) => {
  location.hash = "/" + page;
};
export const dayGap = (d: string, t: string) =>
  Math.round(
    (Date.parse(d + "T00:00:00Z") - Date.parse(t + "T00:00:00Z")) / 86400000,
  );
export function live(rows: Entry[]) {
  const by = new Map(rows.map((r) => [r.id, r]));
  return rows.filter((r) => {
    let p: Entry | undefined = r;
    while (p) {
      if (p.deleted_at || p.archived_at) return false;
      p = p.parent_id ? by.get(p.parent_id) : undefined;
    }
    return true;
  });
}
