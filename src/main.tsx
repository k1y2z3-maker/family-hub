import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import Auth from "./Auth";
import { base } from "./client";
import "./style.css";
function App() {
  const [worker, setWorker] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    const root = document.documentElement;
    const updateColor = () =>
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute(
          "content",
          getComputedStyle(root).getPropertyValue("--bg").trim(),
        );
    const observer = new MutationObserver(updateColor);
    updateColor();
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!matchMedia("(pointer:coarse)").matches) return;
    const prevent = (e: Event) => e.preventDefault();
    document.addEventListener("gesturestart", prevent, { passive: false });
    return () => document.removeEventListener("gesturestart", prevent);
  }, []);
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return;
    let mounted = true;
    navigator.serviceWorker
      .register(base + "sw.js", { scope: base })
      .then((r) => {
        const check = () => {
          if (mounted && r.waiting && navigator.serviceWorker.controller)
            setWorker(r.waiting);
        };
        check();
        r.addEventListener("updatefound", () => {
          r.installing?.addEventListener("statechange", check);
        });
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);
  return (
    <>
      <Auth />
      {worker && (
        <div className="update">
          有新版本可用{" "}
          <button
            onClick={() => {
              if (document.querySelector("form.editor")) {
                alert("請先儲存或關閉編輯表單，再套用更新。");
                return;
              }
              navigator.serviceWorker.addEventListener(
                "controllerchange",
                () => location.reload(),
                { once: true },
              );
              worker.postMessage("apply");
            }}
          >
            更新
          </button>
          <button onClick={() => setWorker(null)}>稍後</button>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
