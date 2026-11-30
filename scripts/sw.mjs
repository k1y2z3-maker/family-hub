import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const files = (await readdir("dist", { recursive: true, withFileTypes: true }))
  .filter((f) => f.isFile() && f.name !== "sw.js")
  .map((f) => (f.parentPath + "/" + f.name).replace(/^dist\//, ""))
  .sort();
const hash = createHash("sha256");
for (const file of files) hash.update(await readFile("dist/" + file));
const worker = await readFile("scripts/worker.js", "utf8");
await writeFile(
  "dist/sw.js",
  worker
    .replace("__BUILD__", hash.update(worker).digest("hex").slice(0, 16))
    .replace("__ASSETS__", JSON.stringify(files)),
);
