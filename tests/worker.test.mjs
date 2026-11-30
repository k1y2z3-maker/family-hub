import test from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { readFile } from "node:fs/promises";
test("service worker caches the shell only and opens a scoped generic push", async () => {
  const handlers = {},
    scope = "https://example.invalid/family-hub/";
  let notification,
    opened,
    assets,
    removed = [];
  const contents = await readFile("scripts/worker.js", "utf8");
  runInNewContext(
    contents.replace(
      "__ASSETS__",
      JSON.stringify(["index.html", "assets/app.js"]),
    ),
    {
      URL,
      self: {
        registration: {
          scope,
          showNotification: async (title, args) =>
            (notification = { title, ...args }),
        },
        addEventListener: (k, fn) => (handlers[k] = fn),
        clients: { claim: async () => {} },
      },
      clients: { openWindow: async (u) => (opened = u) },
      caches: {
        open: async () => ({
          addAll: async (a) => (assets = a),
          match: async () => ({ offline: true }),
        }),
        keys: async () => ["another-app", "family-hub-shell-old"],
        delete: async (k) => removed.push(k),
      },
      fetch: async () => {
        throw Error("offline");
      },
    },
  );
  const wait = (event, extra = {}) =>
    new Promise((ok, fail) =>
      handlers[event]({
        ...extra,
        waitUntil: (p) => Promise.resolve(p).then(ok, fail),
      }),
    );
  await wait("install");
  assert.deepEqual(Array.from(assets), [
    scope + "index.html",
    scope + "assets/app.js",
  ]);
  await wait("activate");
  assert.deepEqual(removed, ["family-hub-shell-old"]);
  for (const url of [
    "https://example.supabase.co/rest/v1/records",
    scope + "not-in-manifest",
    "https://example.invalid/other/",
  ])
    handlers.fetch({
      request: { url, method: "GET" },
      respondWith: () => assert.fail("private response intercepted"),
    });
  const fallback = await new Promise((ok) =>
    handlers.fetch({
      request: { url: scope, method: "GET", mode: "navigate" },
      respondWith: (p) => p.then(ok),
    }),
  );
  assert.equal(fallback.offline, true);
  await wait("push", {
    data: { json: () => ({ id: "untrusted", title: "personal example" }) },
  });
  assert.equal(notification.title, "Family Hub");
  assert.equal(notification.body.includes("personal example"), false);
  await wait("notificationclick", {
    notification: {
      close() {},
      data: { id: "https://example.invalid/other/" },
    },
  });
  assert.equal(opened, scope + "#/notifications");
});
