import { useEffect, useState } from "react";
import { base } from "./client";
const started = performance.now();
export function Startup({ error = "", retry }: { error?: string; retry?: () => void }) {
  const [elapsed, setElapsed] = useState(() => performance.now() - started);
  useEffect(() => {
    const timers = [300, 3000].map(ms => window.setTimeout(() => setElapsed(performance.now() - started), Math.max(0, ms - (performance.now() - started))));
    return () => timers.forEach(clearTimeout);
  }, []);
  return <main className="startup" aria-busy={!error}>
    {(elapsed >= 300 || error) && <div className="startup-content" role={error ? "alert" : "status"}>
      <img src={base + "art/home-touch-111.png"} alt="" />
      <h1>我們的家</h1>
      <p>{error || "正在準備家庭空間"}</p>
      {!error && <><div className="startup-dots" aria-hidden="true"><i/><i/><i/></div>{elapsed >= 3000 && <small>正在確認連線與同步家庭資料，請稍候。</small>}</>}
      {error && retry && <button onClick={retry}>重試</button>}
    </div>}
  </main>;
}
