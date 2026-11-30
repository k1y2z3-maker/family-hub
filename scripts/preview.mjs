import { createServer } from "vite";
import { mkdir, readFile, writeFile } from "node:fs/promises";
const vite = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
});
try {
  const { markup } = await vite.ssrLoadModule("/tests/visual-fixture.tsx");
  const css = await readFile("src/style.css", "utf8");
  const content = markup(),
    art = await readFile("public/art/neighborhood.webp"),
    emblem = await readFile("public/art/family-mark.svg");
  const embed = content
    .replaceAll(
      "/family-hub/art/neighborhood.webp",
      "data:image/webp;base64," + art.toString("base64"),
    )
    .replaceAll(
      "/family-hub/art/family-mark.svg",
      "data:image/svg+xml;base64," + emblem.toString("base64"),
    );
  await mkdir("docs/preview", { recursive: true });
  for (const theme of ["light", "dark"]) {
    const page =
      '<!doctype html><html lang="zh-Hant" data-theme="' +
      theme +
      '"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>家庭首頁 · 虛構資料介面預覽</title><style>' +
      css +
      "</style><body>" +
      embed +
      "</body></html>";
    await writeFile("docs/preview/" + theme + ".html", page);
  }
  const overview =
    '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>Family Hub 手機與桌面預覽</title><style>*{box-sizing:border-box}body{margin:0;background:#d8d0c4;padding:14px;font:16px system-ui;color:#392e25}main{display:flex;gap:12px}section{min-width:0}strong{display:block;padding-bottom:8px}iframe{display:block;border:0;border-radius:9px;height:800px;width:100%}.mobile{width:390px;flex:none}.desktop{flex:1}</style><main><section class="desktop"><strong>桌面 · Warm Earth｜虛構驗收資料</strong><iframe title="桌面預覽" src="light.html"></iframe></section><section class="mobile"><strong>手機 · Midnight Blue｜390 px</strong><iframe title="手機預覽" src="dark.html"></iframe></section></main></html>';
  await writeFile("docs/preview/index.html", overview);
} finally {
  await vite.close();
}
