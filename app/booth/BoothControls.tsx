"use client";

import { useEffect, useState } from "react";

type WakeLock = { release: () => Promise<void> };

/** Keeps a booth screen running: F toggles full screen, the screen stays awake, and the pointer hides when idle. */
export function BoothControls() {
  const [hint, setHint] = useState(true);

  useEffect(() => {
    const root = document.documentElement;
    let lock: WakeLock | null = null;
    let idle = 0;
    const wake = async () => {
      try { lock = await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<WakeLock> } }).wakeLock?.request("screen") ?? null; } catch { lock = null; }
    };
    const full = () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else root.requestFullscreen?.().catch(() => {});
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "f" || e.key === "F") full(); };
    const onMove = () => {
      root.classList.remove("booth-idle");
      window.clearTimeout(idle);
      idle = window.setTimeout(() => root.classList.add("booth-idle"), 3000);
    };
    const onVisible = () => { if (document.visibilityState === "visible") wake(); };
    wake();
    onMove();
    const off = window.setTimeout(() => setHint(false), 8000);
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousemove", onMove);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(off); window.clearTimeout(idle);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("visibilitychange", onVisible);
      root.classList.remove("booth-idle");
      lock?.release().catch(() => {});
    };
  }, []);

  return <button type="button" className={hint ? "booth-hint" : "booth-hint gone"} onClick={() => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else document.documentElement.requestFullscreen?.().catch(() => {}); }}>Press F for full screen</button>;
}
