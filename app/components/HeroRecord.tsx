"use client";

import { useState } from "react";
import { Icon } from "./Icon";

export type HeroCase = {
  operation: string;
  tab: string;
  app: string;
  ask: string;
  result: string;
  never: string[];
  allowedBy: string;
  byPerson: boolean;
  perCall: number;
  per30: number;
  version: string;
  hash: string;
};

/** One operation as a record: what was asked, what crossed, what stayed, who allowed it. The picker switches between the five operations. */
export function HeroRecord({ cases }: { cases: HeroCase[] }) {
  const [at, setAt] = useState(2);
  const c = cases[at] ?? cases[0];
  return (
    <div className="record" aria-label="Example of one operation">
      <div className="picker" role="group" aria-label="Pick an operation">
        {cases.map((k, i) => (
          <button key={k.operation} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{k.tab}</button>
        ))}
      </div>
      <div className="record-ask">
        <span className="label">{c.app} asks <code>{c.operation}</code></span>
        <p>{c.ask}</p>
      </div>
      <div className="record-sides">
        <div>
          <span className="label">Crosses the boundary</span>
          <pre aria-live="polite">{c.result}</pre>
        </div>
        <div className="stayed">
          <span className="label">Stays inside</span>
          <ul className="marks small">
            {c.never.map((n) => <li key={n}><Icon name="x" className="s bad" />{n}</li>)}
          </ul>
        </div>
      </div>
      <div className="record-foot">
        <div>
          <span className="label">Allowed by</span>
          <span className={c.byPerson ? "small person" : "small"}>{c.allowedBy}</span>
        </div>
        <div>
          <span className="label">Most it can reveal</span>
          <span className="measured instrument">{c.perCall} bits an answer, {c.per30.toLocaleString("en")} per 30 days</span>
        </div>
        <div>
          <span className="label">Contract</span>
          <span className="measured instrument">v{c.version} {c.hash}</span>
        </div>
      </div>
    </div>
  );
}
