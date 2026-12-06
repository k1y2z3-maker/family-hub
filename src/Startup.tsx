import { useEffect, useState } from "react";

const started = performance.now();
export function Startup({ error = "", retry }: { error?: string; retry?: () => void }) {
  const [elapsed, setElapsed] = useState(() => performance.now() - started);
  useEffect(() => {
    const timers = [300, 3000].map(ms => window.setTimeout(() => setElapsed(performance.now() - started), Math.max(0, ms - (performance.now() - started))));
    return () => timers.forEach(clearTimeout);
  }, []);
  return <main className="startup" aria-busy={!error}>
    {(elapsed >= 300 || error) && <div className="startup-content" role={error ? "alert" : "status"}>
      <svg className="startup-runner" width="96" height="96" viewBox="0 0 96 96" fill="none" stroke="currentColor" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="65" cy="17" r="8" fill="currentColor" stroke="none"/><path d="M55 32 43 46 58 58 47 82M43 46 28 65 12 65M55 32 70 39 83 29M55 32 39 28 27 39"/><path d="M9 28h15M4 44h17M12 53h10" strokeWidth="3.5" opacity=".65"/></svg>
      <h1>速度</h1>
      <p>{error || "正在加速進入家庭空間"}</p>
      {!error && <><div className="startup-dots" aria-hidden="true"><i/><i/><i/></div>{elapsed >= 3000 && <small>正在確認連線與同步家庭資料，請稍候。</small>}</>}
      {error && retry && <button onClick={retry}>重試</button>}
    </div>}
  </main>;
}
