import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
test("PWA navigation stays inside the repository subpath", async () => {
  const manifest = JSON.parse(await readFile("public/app.webmanifest"));
  assert.equal(manifest.scope, "./");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "./");
});
