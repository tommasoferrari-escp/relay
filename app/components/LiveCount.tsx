"use client";

import { useEffect, useRef, useState } from "react";

type Stats = { answers: number; refused: number; records_handed_over: number };

/** Real counters from the demo apps: answers released, and records handed over (always zero, by design). Refreshes every few seconds. */
export function LiveCount({ every = 5000 }: { every?: number }) {
  const [shown, setShown] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const target = useRef(0);

  useEffect(() => {
    let stop = false;
    let raf = 0;
    const roll = (from: number, to: number) => {
      const t0 = performance.now();
      const dur = Math.min(1400, 300 + Math.abs(to - from) * 40);
      const step = (t: number) => {
        if (stop) return;
        const p = Math.min(1, (t - t0) / dur);
        setShown(Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(step); else setTick((n) => n + 1);
      };
      raf = requestAnimationFrame(step);
    };
    const load = async () => {
      try {
        const r = await fetch("/api/demo/stats", { cache: "no-store" });
        if (!r.ok) return;
        const s = (await r.json()) as Stats;
        if (stop || s.answers === target.current) { if (target.current === 0 && !stop) setShown(s.answers); return; }
        const from = target.current;
        target.current = s.answers;
        roll(from, s.answers);
      } catch { /* keep the last number */ }
    };
    load();
    const id = window.setInterval(load, every);
    return () => { stop = true; cancelAnimationFrame(raf); window.clearInterval(id); };
  }, [every]);

  return (
    <span className="live" aria-live="off">
      <span className="live-item"><span key={tick} className="live-n tick">{shown ?? "…"}</span><span>answers given by the live demos</span></span>
      <span className="live-item"><span className="live-n zero">0</span><span>records handed over</span></span>
    </span>
  );
}
