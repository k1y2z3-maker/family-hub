import { zipSync, strToU8, unzipSync, strFromU8 } from "fflate";
import { sb, rpc } from "./client";
async function digest(bytes: Uint8Array) {
  const hash = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function backup() {
  const values = await rpc<any>("export_family");
  values.app = "1.1.2";
  const files: Record<string, Uint8Array> = {
    "family.json": strToU8(JSON.stringify(values, null, 2)),
  };
  for (const path of values.paths) {
    const { data, error } = await sb.storage
      .from("family-images")
      .download(path);
    if (error || !data) throw Error(error?.message || "附件遺失");
    files["images/" + path] = new Uint8Array(await data.arrayBuffer());
  }
  const hashes: Record<string, string> = {};
  for (const [name, bytes] of Object.entries(files))
    hashes[name] = await digest(bytes);
  files["checksums.json"] = strToU8(JSON.stringify(hashes));
  const quote = (s: unknown) =>
    '"' +
    String(s ?? "")
      .replace(/^[=+@\-\t\r]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  for (const [k, rows] of Object.entries(values.tables) as [
    string,
    Record<string, unknown>[],
  ][]) {
    if (!rows.length) continue;
    const columns = Object.keys(rows[0]);
    files["csv/" + k + ".csv"] = strToU8(
      "\ufeff" +
        [
          columns.map(quote).join(","),
          ...rows.map((v) =>
            columns
              .map((c) =>
                quote(typeof v[c] === "object" ? JSON.stringify(v[c]) : v[c]),
              )
              .join(","),
          ),
        ].join("\r\n"),
    );
  }
  const bytes = zipSync(files, { level: 1 });
  const a = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(bytes)], { type: "application/zip" }),
  );
  a.href = url;
  a.download = "Family-Hub-" + new Date().toISOString().slice(0, 10) + ".zip";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  await rpc("backup_finished");
}
export async function restore(file: File, message: (s: string) => void) {
  if (file.size > 500 * 1024 * 1024)
    throw Error("請分批或以維護工具處理大型備份");
  let total = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (f) => {
      if (f.name.startsWith("csv/")) return false;
      total += f.originalSize;
      if (total > 550 * 1024 * 1024) throw Error("解壓容量過大");
      return (
        f.name === "family.json" ||
        f.name === "checksums.json" ||
        f.name.startsWith("images/")
      );
    },
  });
  if (!files["checksums.json"]) throw Error("缺少完整性校驗清單");
  const hashes = JSON.parse(strFromU8(files["checksums.json"]));
  for (const [name, bytes] of Object.entries(files)) {
    if (name !== "checksums.json" && (await digest(bytes)) !== hashes[name])
      throw Error("備份檔案驗證失敗：" + name);
  }
  if (!files["family.json"]) throw Error("缺少 family.json");
  const payload = JSON.parse(strFromU8(files["family.json"]));
  const report = await rpc<any>("restore_family", {
    backup: payload,
    apply: false,
  });
  for (const k of payload.paths)
    if (!files["images/" + k]) throw Error("備份中缺少圖片 " + k);
  const info =
    "可新增 " +
    report.new_records +
    " 筆內容，已有 " +
    report.duplicates +
    " 筆相同 ID。既有資料將保留。";
  if (!confirm(info + "\n確認執行只新增的還原？")) {
    message("已取消，資料未變更");
    return;
  }
  for (const key of payload.paths) {
    await rpc("reserve_restore_image", { key });
    const { error } = await sb.storage
      .from("family-images")
      .upload(key, files["images/" + key], {
        upsert: false,
        contentType: key.endsWith(".webp") ? "image/webp" : "image/jpeg",
      });
    if (
      error &&
      !["409", "Duplicate"].includes(String((error as any).statusCode)) &&
      !/already exists/i.test(error.message)
    )
      throw error;
  }
  const result = await rpc<any>("restore_family", {
    backup: payload,
    apply: true,
  });
  message("還原完成，新增 " + result.new_records + " 筆內容。");
}
