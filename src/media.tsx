import { useEffect, useRef, useState } from "react";
import { sb, rpc, projectUrl, publishableKey } from "./client";

async function transmit(
  blob: Blob,
  path: string,
  progress: (n: number) => void,
) {
  const { data, error } = await sb.auth.getSession();
  if (error || !data.session) throw Error("登入已失效，請重新登入");
  await new Promise<void>((ok, fail) => {
    const request = new XMLHttpRequest();
    request.open(
      "POST",
      projectUrl + "/storage/v1/object/family-images/" + path,
    );
    request.setRequestHeader("apikey", publishableKey);
    request.setRequestHeader(
      "Authorization",
      "Bearer " + data.session!.access_token,
    );
    request.setRequestHeader("Content-Type", blob.type);
    request.setRequestHeader("Cache-Control", "no-store");
    request.upload.onprogress = (e) => {
      if (e.lengthComputable)
        progress(30 + Math.round((65 * e.loaded) / e.total));
    };
    request.onload = () =>
      request.status >= 200 && request.status < 300
        ? ok()
        : fail(Error("圖片上傳失敗（HTTP " + request.status + "），可重試。"));
    request.timeout = 120000;
    request.onerror = request.ontimeout = () =>
      fail(Error("圖片傳送中斷，請重新連線後重試。"));
    request.send(blob);
  });
}
export async function upload(
  file: File,
  rid: string | null,
  purpose = "content",
  progress: (n: number) => void = () => {},
  avatarSlot?: number,
) {
  if (!file.type.startsWith("image/")) throw Error("請選擇圖片");
  progress(5);
  const img = document.createElement("img"),
    local = URL.createObjectURL(file);
  img.src = local;
  try {
    await img.decode();
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw Error("無法處理圖片");
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    let blob: Blob | null = null;
    for (const quality of [0.88, 0.78, 0.68, 0.56, 0.44]) {
      blob = await new Promise<Blob | null>((ok) =>
        canvas.toBlob(ok, "image/webp", quality),
      );
      if (blob && blob.size <= 512000) break;
    }
    if (!blob || !["image/webp", "image/jpeg"].includes(blob.type))
      blob = await new Promise<Blob | null>((ok) =>
        canvas.toBlob(ok, "image/jpeg", 0.72),
      );
    if (!blob || blob.size > 1048576) throw Error("圖片壓縮後仍過大，請先裁切");
    progress(30);
    const extension = blob.type === "image/webp" ? "webp" : "jpg";
    const key = purpose === "default-avatar"
      ? await rpc<string>("reserve_default_avatar", { slot_no: avatarSlot, extension })
      : await rpc<string>("reserve_image", { rid, purpose_name: purpose, extension });
    try {
      await transmit(blob, key, progress);
      await rpc(purpose === "default-avatar" ? "finish_default_avatar" : "finish_image", { key });
      progress(100);
    } catch (e) {
      await sb.rpc("cancel_upload", { key });
      throw e;
    }
  } finally {
    URL.revokeObjectURL(local);
  }
}
export function Photo({
  name,
  alt = "",
  zoom = false,
}: {
  name: string;
  alt?: string;
  zoom?: boolean;
}) {
  const [url, set] = useState(""),
    [thumb, setThumb] = useState(""),
    [full, show] = useState(false),
    [failed, fail] = useState(false),
    ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let alive = true;
    const urls: string[] = [];
    set("");
    setThumb("");
    fail(false);
    async function load() {
      try {
        const { data, error } = await sb.storage
          .from("family-images")
          .download(name);
        if (error || !data) throw error;
        if (!alive) return;
        const source = URL.createObjectURL(data);
        urls.push(source);
        set(source);
        if (zoom && "createImageBitmap" in window) {
          const bitmap = await createImageBitmap(data);
          try {
            const c = document.createElement("canvas"),
              s = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height));
            c.width = Math.max(1, Math.round(bitmap.width * s));
            c.height = Math.max(1, Math.round(bitmap.height * s));
            c.getContext("2d")?.drawImage(bitmap, 0, 0, c.width, c.height);
            const small = await new Promise<Blob | null>((ok) =>
              c.toBlob(ok, "image/webp", 0.7),
            );
            if (alive && small) {
              const u = URL.createObjectURL(small);
              urls.push(u);
              setThumb(u);
            }
          } finally {
            bitmap.close();
          }
        }
      } catch {
        if (alive) fail(true);
      }
    }
    let observer: IntersectionObserver | undefined;
    if (ref.current && "IntersectionObserver" in window) {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((x) => x.isIntersecting)) {
            observer?.disconnect();
            void load();
          }
        },
        { rootMargin: "160px" },
      );
      observer.observe(ref.current);
    } else void load();
    return () => {
      alive = false;
      observer?.disconnect();
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [name, zoom]);
  useEffect(() => {
    if (!full) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") show(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [full]);
  if (!url)
    return (
      <span
        ref={ref}
        aria-label={failed ? "圖片暫無法讀取" : "讀取圖片"}
        className="photo-placeholder"
      >
        {failed ? "圖片暫無法讀取" : ""}
      </span>
    );
  const image = (
    <img src={thumb || url} alt={alt} loading="lazy" className="photo" />
  );
  return (
    <>
      {zoom ? (
        <button
          type="button"
          className="thumbnail"
          aria-label={"放大圖片 " + alt}
          onClick={() => show(true)}
        >
          {image}
        </button>
      ) : (
        image
      )}
      {full && (
        <dialog open className="lightbox" aria-label="圖片預覽">
          <button autoFocus onClick={() => show(false)}>
            關閉圖片
          </button>
          <img src={url} alt={alt} />
        </dialog>
      )}
    </>
  );
}
