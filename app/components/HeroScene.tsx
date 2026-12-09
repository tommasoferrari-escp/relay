"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, Mark } from "./Icon";
import { SCENES } from "./scenes";

const CYCLE_MS = 7000;

/**
 * A company's or a person's data on the left, Relay in the middle, an agent or app on the right that receives one answer. Cycles through everyday cases.
 * `count` limits how many cases show; `kiosk` keeps it cycling for an unattended screen (no pause on hover, no tabs).
 */
export function HeroScene({ count = 3, kiosk = false }: { count?: number; kiosk?: boolean }) {
  const scenes = SCENES.slice(0, count);
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(true);
  const userPicked = useRef(false);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!still || kiosk) setPaused(false);
  }, [kiosk]);

  useEffect(() => {
    if (paused || userPicked.current) return;
    const t = window.setTimeout(() => setAt((i) => (i + 1) % scenes.length), CYCLE_MS);
    return () => window.clearTimeout(t);
  }, [at, paused, scenes.length]);

  const hold = kiosk ? undefined : () => setPaused(true);
  const s = scenes[at];
  return (
    <figure className={kiosk ? "scene kiosk" : "scene"} aria-label="How Relay answers without handing over data" onMouseEnter={hold} onMouseLeave={kiosk ? undefined : () => setPaused(false)} onFocus={hold}>
      {kiosk ? null : (
        <div className="scene-tabs" role="group" aria-label="Pick an example">
          {scenes.map((k, i) => (
            <button key={k.tab} type="button" aria-pressed={i === at} onClick={() => { userPicked.current = true; setAt(i); }}>{k.tab}</button>
          ))}
        </div>
      )}
      <div className="scene-stage" key={at}>
        <div className="scene-data">
          <div className="scene-head"><Icon name={s.sourceIcon} className="s" />{s.source}</div>
          <ul>
            {s.rows.map(([k, v], i) => (
              <li key={k} style={{ "--i": i } as React.CSSProperties}><span className="muted">{k}</span><span>{v}</span><Icon name="lock" className="s scene-lock" /></li>
            ))}
          </ul>
          <p className="scene-note">Stays here. Never sent on.</p>
          <span className="scene-scan" aria-hidden="true" />
        </div>
        <div className="scene-spine" aria-hidden="true">
          <span className="scene-line" />
          <span className="scene-badge"><Mark />Relay</span>
          <span className="scene-pulse" />
        </div>
        <div className="scene-app">
          <div className="scene-head"><Icon name="person" className="s" />{s.app}</div>
          <p className="scene-q">{s.question}</p>
          <div className="scene-a">
            <span className="label">The only thing it receives</span>
            <strong>{s.answer}</strong>
          </div>
        </div>
      </div>
      {kiosk ? (
        <div className="scene-dots" aria-hidden="true">{scenes.map((k, i) => <span key={k.tab} className={i === at ? "on" : undefined} />)}</div>
      ) : (
        <figcaption className="small muted">Made-up sample data.</figcaption>
      )}
    </figure>
  );
}
