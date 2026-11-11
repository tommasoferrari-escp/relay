"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, Mark, type IconName } from "./Icon";

type Scene = {
  tab: string;
  source: string;
  sourceIcon: IconName;
  rows: [string, string][];
  app: string;
  question: string;
  answer: string;
};

/** Three everyday cases. The data on the left is sample data from the live demos; the answers have the exact shape each contract allows. */
const SCENES: Scene[] = [
  {
    tab: "A calendar",
    source: "Lea's calendar",
    sourceIcon: "calendar",
    rows: [["Mon 10:00", "Physio appointment"], ["Tue 13:00", "Lunch with Sam, Café Lindt"], ["Wed 18:00", "Therapy session"], ["Thu 11:00", "Job interview at Acme"]],
    app: "A tutoring site",
    question: "When could Lea take a one-hour lesson next week?",
    answer: "Tuesday 15:00 or Thursday 09:00",
  },
  {
    tab: "A bank account",
    source: "Lea's bank history",
    sourceIcon: "bank",
    rows: [["2 Nov", "Supermarket, €42.10"], ["3 Nov", "Pharmacy, €18.90"], ["5 Nov", "Dating app, €29.99"], ["6 Nov", "Rent, €950.00"]],
    app: "A budgeting coach",
    question: "Roughly how much does Lea spend on groceries a month?",
    answer: "Between €250 and €350",
  },
  {
    tab: "A customer record",
    source: "Northwind's customer record",
    sourceIcon: "database",
    rows: [["Order", "NW-1001, delivered"], ["Name", "Marta Keller"], ["Email", "marta.keller@example.com"], ["Note", "Gift, please do not call"]],
    app: "An AI support agent",
    question: "Can order NW-1001 be refunded?",
    answer: "Yes. It was delivered in the last 30 days.",
  },
];

const CYCLE_MS = 7000;

/** The hero: someone's data on the left, Relay in the middle, an app on the right that receives one answer. Cycles through three cases. */
export function HeroScene() {
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(true);
  const userPicked = useRef(false);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!still) setPaused(false);
  }, []);

  useEffect(() => {
    if (paused || userPicked.current) return;
    const t = window.setTimeout(() => setAt((i) => (i + 1) % SCENES.length), CYCLE_MS);
    return () => window.clearTimeout(t);
  }, [at, paused]);

  const s = SCENES[at];
  return (
    <figure className="scene" aria-label="How Relay answers without handing over data" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)}>
      <div className="scene-tabs" role="group" aria-label="Pick an example">
        {SCENES.map((k, i) => (
          <button key={k.tab} type="button" aria-pressed={i === at} onClick={() => { userPicked.current = true; setAt(i); }}>{k.tab}</button>
        ))}
      </div>
      <div className="scene-stage" key={at}>
        <div className="scene-data">
          <div className="scene-head"><Icon name={s.sourceIcon} className="s" />{s.source}</div>
          <ul>
            {s.rows.map(([k, v]) => (
              <li key={k}><span className="muted">{k}</span><span>{v}</span><Icon name="lock" className="s scene-lock" /></li>
            ))}
          </ul>
          <p className="scene-note">Stays here. Never sent to the app.</p>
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
      <figcaption className="small muted">Sample data from the live demos.</figcaption>
    </figure>
  );
}
