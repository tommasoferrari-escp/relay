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
  const [stopped, setStopped] = useState(false);
  const manual = useRef(false);
  useEffect(() => {
    if (manual.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setTimeout(() => setAt((i) => (i + 1) % 3), STEP_MS);
    return () => window.clearTimeout(id);
  }, [at]);
  const pick = (i: number) => { manual.current = true; setAt(i); };
  const items = [
    ["Connect your data and tools", "A database, an API or an MCP server."],
    ["Tick what each AI tool may ask", "Short, fixed questions. Nothing else gets through."],
    ["AI tools get only answers", "Each one is logged. Stop any time."],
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
          <div className="d-receipt">
            <span className="d-brand"><Mark />Northwind&apos;s tools</span>
            <ul className="d-log">
              <li><span>Shop</span>Orders and deliveries</li>
              <li><span>CRM</span>Accounts and contacts</li>
              <li><span>HR tool</span>Leave and contracts</li>
            </ul>
            <span className="small muted">Example company. Records stay in the tools.</span>
          </div>
        ) : at === 1 ? (
          <div className="d-phone">
            <span className="d-brand"><Mark />Relay</span>
            <h3>The support agent may ask</h3>
            <ul className="marks">
              <li><Icon name="check" className="s ok" />Can this order be refunded?</li>
              <li><Icon name="x" className="s bad" />Is this account at risk?</li>
              <li><Icon name="x" className="s bad" />Anything not on the list</li>
            </ul>
          </div>
        ) : (
          <div className="d-receipt">
            <p className="d-answer">Yes, refundable</p>
            <ul className="d-log">
              <li className={stopped ? "off" : undefined}><span>Today 10:27</span>Support agent: refund check, yes</li>
              <li className={stopped ? "off" : undefined}><span>Today 10:26</span>Support agent: address, refused</li>
              {stopped ? <li className="stop"><span>Just now</span>You stopped the support agent</li> : null}
            </ul>
            <button type="button" className={stopped ? "btn" : "btn danger"} onClick={() => setStopped((s) => !s)}>{stopped ? "Let it ask again" : "Stop this agent"}</button>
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
      <p className={full ? "d-mini-msg bad" : "d-mini-msg"}>{full ? "Limit reached. Refused until next month." : `${total - used} answers left this month`}</p>
      <div className="row">
        <button type="button" className="btn small dark" onClick={() => setUsed((u) => Math.min(total, u + 1))} disabled={full}>Ask again</button>
        <button type="button" className="btn small" onClick={() => setUsed(0)}>New month</button>
      </div>
    </div>
  );
}

/** A switch: on, the agent can ask; off, it gets nothing. */
export function StopTile() {
  const [on, setOn] = useState(true);
  return (
    <div className="d-mini">
      <button type="button" className="d-switch" role="switch" aria-checked={on} onClick={() => setOn((v) => !v)}><span /></button>
      <p className={on ? "d-mini-msg ok" : "d-mini-msg bad"}>{on ? "The support agent can ask" : "Stopped. It gets nothing."}</p>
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
      <p className="d-msg r"><span>Relay</span>Yes. Delivered within 30 days.</p>
      <p className="d-msg a"><span>AI support agent</span>What is the customer&apos;s address?</p>
      <p className="d-msg r no"><span>Relay</span>Refused. Not on the list.</p>
    </div>
  );
}
