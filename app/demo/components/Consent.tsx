"use client";

import type { Consent } from "../lib/client";
import type { ContractInfo } from "../lib/types";

/** The main button of a personal demo. Shows what is happening while the Relay window or the call is in progress. */
export function ActionButton({ consent, busy, working = "Asking Relay", onClick, children }: { consent: Consent; busy: boolean; working?: string; onClick: () => void; children: React.ReactNode }) {
  const label = consent.phase === "linking" ? "Opening the Relay window" : consent.phase === "waiting" ? "Waiting for your answer in the Relay window" : busy ? working : null;
  return (
    <button type="button" className="btn primary" onClick={onClick} disabled={!!label || !consent.loaded || consent.phase !== "idle"} aria-busy={!!label}>
      {label ? <><span className="spin" aria-hidden="true" />{label}</> : children}
    </button>
  );
}

/** What the contract promises, in the words the consent window uses. */
export function Gets({ app, contract }: { app: string; contract: ContractInfo }) {
  return (
    <dl className="kv" style={{ marginTop: 14 }}>
      <dt><span className="tick" aria-hidden="true">✓</span> {app} gets</dt>
      <dd>{contract.gets}</dd>
      <dt><span className="cross" aria-hidden="true">×</span> {app} never sees</dt>
      <dd>{contract.never_sees}</dd>
    </dl>
  );
}

/** Grant state, the "Start over" button, and messages from the consent step. */
export function ConsentStatus({ app, consent, onForget }: { app: string; consent: Consent; onForget: () => void }) {
  async function startOver() {
    if (await consent.forget()) onForget();
  }
  return (
    <div style={{ marginTop: 12 }}>
      {consent.grantId ? (
        <div className="row between">
          <p className="sm" style={{ margin: 0 }}>
            <span className="pill p-g">Approved</span>{" "}
            <span className="muted">You approved {app} in this browser. It can ask again without a new window.</span>
          </p>
          <button type="button" className="btn sm" onClick={startOver} disabled={consent.phase !== "idle"}>
            {consent.phase === "forgetting" ? <><span className="spin" aria-hidden="true" />Revoking</> : "Start over"}
          </button>
        </div>
      ) : null}
      <div aria-live="polite">
        {consent.notice ? <p className="sm muted" style={{ margin: "8px 0 0" }}>{consent.notice}</p> : null}
      </div>
      {consent.error ? <p className="err" role="alert">{consent.error}</p> : null}
    </div>
  );
}
