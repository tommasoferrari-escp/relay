"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, Mark, type IconName } from "../Icon";

export type RotWord = { text: string; icon: IconName; tone: "amber" | "blue" | "green" | "violet" };

/**
 * A word in the headline that changes on its own, with its own colour each time.
 * Every word sits in the same cell so they cross-fade in place; the pill's width follows the word that is showing.
 */
export function RotatingWord({ words }: { words: RotWord[] }) {
  const [at, setAt] = useState(0);
  const [widths, setWidths] = useState<number[] | null>(null);
  const refs = useRef<(HTMLSpanElement | null)[]>([]);
  useEffect(() => {
    const measure = () => setWidths(refs.current.map((el) => el?.offsetWidth ?? 0));
    measure();
    document.fonts?.ready.then(measure).catch(() => {});
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setAt((i) => (i + 1) % words.length), 2600);
    return () => window.clearInterval(id);
  }, [words.length]);
  return (
    <span className={`d-rot tone-${words[at].tone}`} style={widths?.[at] ? { width: `calc(${widths[at]}px + 0.5em)` } : undefined}>
      {words.map((w, i) => (
        <span key={w.text} ref={(el) => { refs.current[i] = el; }} className={i === at ? "d-rot-word on" : "d-rot-word"} aria-hidden={i !== at}><Icon name={w.icon} />{w.text}</span>
      ))}
    </span>
  );
}

const STEP_MS = 6000;

/** Three steps on the left; the panel on the right shows each one and can be used. Advances on its own until someone clicks. */
export function Steps() {
  const [at, setAt] = useState(0);
  const [allowed, setAllowed] = useState(false);
  const [stopped, setStopped] = useState(false);
  const manual = useRef(false);
  useEffect(() => {
    if (manual.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setTimeout(() => setAt((i) => (i + 1) % 3), STEP_MS);
    return () => window.clearTimeout(id);
  }, [at]);
  const pick = (i: number) => { manual.current = true; setAt(i); };
  const items = [
    ["An app asks one question", "A tutoring site wants to know when you're free. It asks Relay, not your calendar."],
    ["You approve it in plain words", "One small window: what the app gets, what it never sees, one button."],
    ["It gets the answer. You keep the receipt.", "Every answer is listed on a private page, with a button to stop."],
  ];
  return (
    <div className="d-steps">
      <ol className="d-steps-list">
        {items.map(([t, d], i) => (
          <li key={t}>
            <button type="button" className="d-step" aria-pressed={i === at} onClick={() => pick(i)}>
              <span className="d-step-n">{i + 1}</span>
              <span className="d-step-t">{t}</span>
              {i === at ? <span className="d-step-d">{d}</span> : null}
              {i === at && !manual.current ? <span className="d-step-bar" key={at} /> : null}
            </button>
          </li>
        ))}
      </ol>
      <div className="d-tray d-steps-view" key={at} onPointerDown={() => { manual.current = true; }}>
        {at === 0 ? (
          <div className="d-chat">
            <span className="d-chat-who"><Icon name="calendar" className="s" />Luma Tutoring</span>
            <p className="d-bubble">When is Lea free for a one-hour lesson next week?</p>
            <span className="d-chat-to"><Mark />asks Relay, not the calendar</span>
          </div>
        ) : at === 1 ? (
          <div className="d-phone">
            <span className="d-brand"><Mark />Relay</span>
            {allowed ? (
              <>
                <h3>Approved</h3>
                <p className="muted">Luma Tutoring gets up to 3 free times for 30 days. Nothing else.</p>
                <button type="button" className="btn block" onClick={() => setAllowed(false)}>Undo</button>
              </>
            ) : (
              <>
                <h3>Luma Tutoring wants to know when you&apos;re free</h3>
                <ul className="marks">
                  <li><Icon name="check" className="s ok" />It gets up to 3 free times</li>
                  <li><Icon name="x" className="s bad" />It never sees what&apos;s in your calendar</li>
                </ul>
                <button type="button" className="btn dark block" onClick={() => setAllowed(true)}>Allow for 30 days</button>
                <button type="button" className="btn block">Not now</button>
              </>
            )}
          </div>
        ) : (
          <div className="d-receipt">
            <p className="d-answer">Tuesday 15:00 or Thursday 09:00</p>
            <ul className="d-log">
              <li className={stopped ? "off" : undefined}><span>Today 10:27</span>Luma Tutoring got 3 free times</li>
              <li className={stopped ? "off" : undefined}><span>Today 10:26</span>You allowed Luma Tutoring</li>
              {stopped ? <li className="stop"><span>Just now</span>You stopped sharing</li> : null}
            </ul>
            <button type="button" className={stopped ? "btn" : "btn danger"} onClick={() => setStopped((s) => !s)}>{stopped ? "Share again" : "Stop sharing"}</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** A monthly limit you can use up: each question takes a share; when it is gone, Relay refuses. */
export function LimitTile() {
  const total = 6;
  const [used, setUsed] = useState(2);
  const full = used >= total;
  return (
    <div className="d-mini">
      <div className="d-meter" role="img" aria-label={`${used} of ${total} answers used this month`}>
        {Array.from({ length: total }, (_, i) => <span key={i} className={i < used ? "on" : undefined} />)}
      </div>
      <p className={full ? "d-mini-msg bad" : "d-mini-msg"}>{full ? "Limit reached. Relay refuses until next month." : `${total - used} answers left this month`}</p>
      <div className="row">
        <button type="button" className="btn small dark" onClick={() => setUsed((u) => Math.min(total, u + 1))} disabled={full}>Ask again</button>
        <button type="button" className="btn small" onClick={() => setUsed(0)}>New month</button>
      </div>
    </div>
  );
}

/** A switch: on, the app can ask; off, it gets nothing. */
export function StopTile() {
  const [on, setOn] = useState(true);
  return (
    <div className="d-mini">
      <button type="button" className="d-switch" role="switch" aria-checked={on} onClick={() => setOn((v) => !v)}><span /></button>
      <p className={on ? "d-mini-msg ok" : "d-mini-msg bad"}>{on ? "Luma Tutoring can ask" : "Stopped. It gets nothing."}</p>
      <span className="small muted">Try the switch.</span>
    </div>
  );
}

/** An AI agent asking through Relay, as a short looping exchange. */
export function AgentTile() {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setN((k) => k + 1), 6500);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="d-agent" key={n}>
      <p className="d-msg a"><span>AI support agent</span>Can order NW-1001 be refunded?</p>
      <p className="d-msg r"><span>Relay</span>Yes. Reason: delivered in the last 30 days.</p>
      <p className="d-msg a"><span>AI support agent</span>What is the customer&apos;s address?</p>
      <p className="d-msg r no"><span>Relay</span>Refused. That question is not on the list.</p>
    </div>
  );
}
