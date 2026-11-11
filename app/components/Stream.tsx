"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, Mark } from "./Icon";
import { SCENES } from "./scenes";

/** The short form of each answer, as the app would receive it. Same cases and sample data as the hero. */
const SHORT = ["Tue 15:00 or Thu 09:00", "€250 to €350", "Yes, refundable", "Top 3 trips, in order", "Vegetarian, flies from Berlin"];

const clamp = (n: number) => Math.min(96, Math.max(4, n));

/**
 * A band with a line people can drag. Left of the line: the raw, private details. Right of it: what the app receives instead.
 * Each column is one case, so moving the line across it turns several details into one answer. The line drifts on its own
 * until someone takes it (or always, on an unattended screen), and works with the keyboard as a slider.
 */
export function Stream({ tall = false }: { tall?: boolean }) {
  const [x, setX] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const lastTouch = useRef(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let phase = 0;
    let prev = performance.now();
    const step = (t: number) => {
      const dt = t - prev; prev = t;
      const idle = !held.current && t - lastTouch.current > 6000;
      if (idle && !document.hidden) {
        phase += dt / 9000;
        const target = 50 + 34 * Math.sin(phase * Math.PI * 2);
        setX((cur) => cur + (target - cur) * Math.min(1, dt / 500));
      }
      raf = requestAnimationFrame(step);
    };
    lastTouch.current = -6000;
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  const at = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !r.width) return;
    setX(clamp(((clientX - r.left) / r.width) * 100));
  };
  const down = (e: React.PointerEvent) => {
    held.current = true; lastTouch.current = performance.now();
    e.currentTarget.setPointerCapture(e.pointerId);
    at(e.clientX);
  };
  const move = (e: React.PointerEvent) => { if (held.current) { lastTouch.current = performance.now(); at(e.clientX); } };
  const up = () => { held.current = false; lastTouch.current = performance.now(); };
  const key = (e: React.KeyboardEvent) => {
    const d = e.key === "ArrowLeft" ? -4 : e.key === "ArrowRight" ? 4 : e.key === "Home" ? -100 : e.key === "End" ? 100 : 0;
    if (!d) return;
    e.preventDefault(); lastTouch.current = performance.now();
    setX((cur) => clamp(cur + d));
  };

  return (
    <div ref={box} className={tall ? "stream tall" : "stream"} style={{ "--x": `${x}%` } as React.CSSProperties} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div className="stream-layer raw" aria-hidden="true">
        {SCENES.map((s) => (
          <div className="stream-col" key={s.tab}>
            <span className="stream-label"><Icon name={s.sourceIcon} className="s" />{s.source}</span>
            {s.rows.slice(0, 3).map(([, v]) => <span className="stream-chip held" key={v}>{v}</span>)}
          </div>
        ))}
      </div>
      <div className="stream-layer ans" aria-hidden="true">
        {SCENES.map((s, i) => (
          <div className="stream-col" key={s.tab}>
            <span className="stream-label">{s.app} gets</span>
            <span className="stream-chip out">{SHORT[i]}</span>
          </div>
        ))}
      </div>
      <span className="stream-cap left" aria-hidden="true">Raw data. Stays private.</span>
      <span className="stream-cap right" aria-hidden="true">What the app receives</span>
      <div className="stream-wall">
        <button type="button" className="stream-badge" role="slider" aria-label="Move the Relay line: raw data on the left, answers on the right" aria-valuemin={4} aria-valuemax={96} aria-valuenow={Math.round(x)} aria-valuetext={`${Math.round(x)} percent raw data`} onKeyDown={key}>
          <Icon name="arrow" className="s flip" /><Mark />Relay<Icon name="arrow" className="s" />
        </button>
      </div>
      <p className="visually-hidden">Example: from a calendar full of private appointments, a tutoring site receives only two free times.</p>
    </div>
  );
}
