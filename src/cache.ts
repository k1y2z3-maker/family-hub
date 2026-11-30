const prefix = "family-hub-cache-v1-";
const dbFor = (id: string): Promise<IDBDatabase> =>
  new Promise((ok, fail) => {
    const r = indexedDB.open(prefix + id, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("data");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
export async function cached<T>(
  id: string,
  key: string,
  value?: unknown,
): Promise<T | undefined> {
  const db = await dbFor(id);
  try {
    return await new Promise((ok, fail) => {
      const t = db.transaction(
        "data",
        value === undefined ? "readonly" : "readwrite",
      );
      const s = t.objectStore("data");
      const request = value === undefined ? s.get(key) : s.put(value, key);
      t.oncomplete = () => ok(value === undefined ? request.result : undefined);
      t.onerror = () => fail(t.error);
      t.onabort = () => fail(t.error);
    });
  } finally {
    db.close();
  }
}
export async function purge(id: string) {
  await new Promise<void>((ok, fail) => {
    const r = indexedDB.deleteDatabase(prefix + id);
    r.onsuccess = () => ok();
    r.onerror = () => fail(r.error);
    r.onblocked = () => fail(Error("請關閉其他 Family Hub 分頁後重試"));
  });
}
