import type { Kind } from "./types";
export type Field = [
  string,
  string,
  "date" | "time" | "url" | "text" | "number" | "select",
  string[]?,
];
const url: Field = ["url", "相關網址", "url"],
  maps: Field = ["maps", "Google Maps 連結", "url"],
  place: Field = ["place", "地點或地址", "text"],
  tags: Field = ["tags", "標籤（以逗號分隔）", "text"],
  quantity: Field = ["quantity", "數量及單位", "text"],
  priority: Field = [
    "priority",
    "優先程度",
    "select",
    ["一般", "重要", "緊急"],
  ],
  repeat: Field = [
    "repeat",
    "重複方式",
    "select",
    ["不重複", "每週", "每月", "每年"],
  ],
  interval: Field = ["interval", "每隔幾週／月／年", "number"],
  until: Field = ["until", "重複結束日期", "date"],
  remind: Field = ["reminder", "提前幾天提醒", "number"];
export const fields: Record<Kind, Field[]> = {
  discussion: [tags, url],
  comment: [],
  task: [priority, repeat, interval, until],
  shopping: [quantity, ["spec", "商品規格", "text"], place, url],
  list: [],
  item: [quantity],
  event: [
    [
      "type",
      "活動類型",
      "select",
      ["一般活動", "生日", "週年紀念日", "重要日期"],
    ],
    ["startTime", "開始時間（留空為全天）", "time"],
    ["endTime", "結束時間", "time"],
    place,
    maps,
    remind,
    repeat,
    interval,
    until,
  ],
  exception: [
    ["original", "原定日期", "date"],
    ["startTime", "開始時間", "time"],
    ["endTime", "結束時間", "time"],
    place,
    maps,
  ],
  trip: [["destination", "目的地", "text"], url],
  stop: [
    ["day", "行程第幾天", "number"],
    ["startTime", "時間", "time"],
    place,
    maps,
    url,
    ["type", "行程類型", "select", ["景點", "餐廳", "交通", "其他"]],
    ["transport", "交通方式", "text"],
    ["duration", "停留時間", "text"],
    ["hours", "營業時間", "text"],
  ],
  candidate: [
    ["type", "地點類型", "select", ["景點", "餐廳"]],
    place,
    maps,
    url,
  ],
  transport: [
    ["carrier", "航空／交通公司", "text"],
    ["number", "航班或車次", "text"],
    ["origin", "出發機場或車站", "text"],
    ["arrival", "抵達機場或車站", "text"],
    ["startTime", "出發時間", "time"],
    ["endTime", "抵達時間", "time"],
    ["booking", "訂位或租車資訊", "text"],
    url,
  ],
  stay: [place, maps, ["booking", "訂房資訊", "text"], url],
  collection: [
    place,
    maps,
    url,
    tags,
    ["purchase", "購買日期", "date"],
    ["warranty", "保固期限", "date"],
  ],
};
export const hasDates = (k: Kind) =>
  [
    "task",
    "shopping",
    "event",
    "exception",
    "trip",
    "stop",
    "stay",
    "transport",
  ].includes(k);
export const hasEnd = (k: Kind) =>
  ["event", "exception", "trip", "stay", "transport"].includes(k);
export const hasMembers = (k: Kind) =>
  ["event", "trip", "task", "shopping"].includes(k);
