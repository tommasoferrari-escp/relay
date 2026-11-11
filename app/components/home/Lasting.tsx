"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "../Icon";

/** Sample answers for twelve weeks of one connection. Illustrative: the same question, asked again each week. */
const WEEKS = ["Tue 15:00, Thu 09:00", "Mon 16:00, Wed 10:00", "Tue 15:00, Fri 11:00", "Wed 14:00, Thu 09:00", "Mon 09:00, Tue 15:00", "Thu 16:00, Fri 10:00", "Tue 15:00, Wed 11:00", "Mon 16:00, Thu 09:00", "Tue 10:00, Fri 14:00", "Wed 15:00, Thu 09:00", "Mon 11:00, Tue 15:00", "Thu 09:00, Fri 16:00"];
const PER_MONTH = 4;

/**
 * One approval can cover later questions too, for as long as the person chose (up to 90 days), until they stop it.
 * Plays on its own; the visitor can scrub the weeks or press Stop sharing to end the connection.
 */
export function Lasting() {
  const [week, setWeek] = useState(1);
  const [stoppedAt, setStoppedAt] = useState<number | null>(null);
  const manual = useRef(false);
  useEffect(() => {
    if (manual.current || stoppedAt !== null || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setTimeout(() => setWeek((w) => (w >= WEEKS.length ? 1 : w + 1)), 1400);
    return () => window.clearTimeout(id);
  }, [week, stoppedAt]);

  const live = stoppedAt === null ? week : Math.min(week, stoppedAt);
  const answers = live;
  const month = Math.ceil(live / PER_MONTH);
  const usedThisMonth = ((live - 1) % PER_MONTH) + 1;
  const pick = (w: number) => { manual.current = true; setWeek(w); };

  return (
    <div className="last">
      <div className="last-top">
        <div className="last-stat"><span className="label">Approvals</span><b>1</b></div>
        <div className="last-stat"><span className="label">Answers so far</span><b key={answers} className="last-tick">{answers}</b></div>
        <div className="last-stat"><span className="label">Records handed over</span><b className="ok">0</b></div>
        <div className="last-stat"><span className="label">Month {month} limit used</span><span className="last-meter" aria-hidden="true">{Array.from({ length: PER_MONTH }, (_, i) => <i key={i} className={i < usedThisMonth ? "on" : undefined} />)}</span></div>
      </div>

      <ol className="last-weeks" aria-label="Weeks of this connection">
        {WEEKS.map((_, i) => {
          const w = i + 1;
          const dead = stoppedAt !== null && w > stoppedAt;
          return (
            <li key={w}>
              <button type="button" className={dead ? "dead" : w === week ? "on" : w < week ? "done" : undefined} aria-pressed={w === week} aria-label={`Week ${w}`} onClick={() => pick(w)}>
                <span>{w === 1 ? <Icon name="person" className="s" /> : dead ? <Icon name="x" className="s" /> : <Icon name="check" className="s" />}</span>
                <small>W{w}</small>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="last-now" aria-live="polite">
        {stoppedAt !== null && week > stoppedAt ? (
          <p className="last-line"><span className="chip bad">Stopped</span> Lea stopped sharing in week {stoppedAt}. Luma Tutoring gets nothing more.</p>
        ) : week === 1 ? (
          <p className="last-line"><span className="chip person">Week 1</span> Lea approves once. Luma Tutoring gets: <b>{WEEKS[0]}</b></p>
        ) : (
          <p className="last-line"><span className="chip">Week {week}</span> No new approval. Luma asks again and gets: <b>{WEEKS[week - 1]}</b></p>
        )}
        <div className="row">
          {stoppedAt === null
            ? <button type="button" className="btn small danger" onClick={() => { manual.current = true; setStoppedAt(week); }}>Stop sharing now</button>
            : <button type="button" className="btn small" onClick={() => { manual.current = false; setStoppedAt(null); setWeek(1); }}>Start again</button>}
          <span className="small muted">Sample answers. Click a week, or stop the connection to see what happens.</span>
        </div>
      </div>
    </div>
  );
}
