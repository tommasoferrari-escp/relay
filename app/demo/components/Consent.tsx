"use client";

import { Icon } from "@/app/components/Icon";
import { DemoApiError, type Consent } from "../lib/client";
import type { ContractInfo } from "../lib/types";

/** A failed operation call, as the page shows it. `spent` means Relay refused because the disclosure budget of this approval is used up. */
export type Failure = { text: string; spent: boolean };
export const failureOf = (consent: Consent, e: unknown): Failure => ({ text: consent.explain(e), spent: e instanceof DemoApiError && e.code === "budget_exhausted" });

/** An error line inside the app: one icon, plain words. */
export function ErrorNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="notice bad" role="alert">
      <Icon name="alert" />
      <span>{children}</span>
    </p>
  );
}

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
    <ul className="marks small">
      <li><Icon name="check" className="s ok" /><span><b>{app} gets</b> <span className="muted">{contract.gets}</span></span></li>
      <li><Icon name="x" className="s bad" /><span><b>{app} never sees</b> <span className="muted">{contract.never_sees}</span></span></li>
    </ul>
  );
}

/** Grant state, the "Start over" button, messages from the consent step, and the error of the last call. */
export function ConsentStatus({ app, consent, failure, onForget }: { app: string; consent: Consent; failure?: Failure | null; onForget: () => void }) {
  async function startOver() {
    if (await consent.forget()) onForget();
  }
  const spent = !!failure?.spent && !!consent.grantId;
  const startOverButton = (
    <button type="button" className="btn small" onClick={startOver} disabled={consent.phase !== "idle"} aria-busy={consent.phase === "forgetting"}>
      {consent.phase === "forgetting" ? <><span className="spin" aria-hidden="true" />Revoking</> : "Start over"}
    </button>
  );
  return (
    <div className="stack s">
      {spent ? (
        <div className="notice bad" role="alert">
          <Icon name="alert" />
          <div className="stack s">
            <p><b>{app} has used up its disclosure budget for this approval.</b> Relay refused this question and released nothing. The budget is counted per approval and per 30 days.</p>
            <p>Start over revokes this approval. You can then approve again, and the new approval comes with its own budget.</p>
            <div>{startOverButton}</div>
          </div>
        </div>
      ) : consent.grantId ? (
        <div className="row between">
          <p className="small grow">
            <span className="chip person">Approved</span>{" "}
            <span className="muted">You approved {app} in this browser. It can ask again without a new window.</span>
          </p>
          {startOverButton}
        </div>
      ) : null}
      <div aria-live="polite">
        {consent.notice ? <p className="small muted">{consent.notice}</p> : null}
      </div>
      {consent.error ? <ErrorNote>{consent.error}</ErrorNote> : null}
      {failure && !spent ? <ErrorNote>{failure.text}</ErrorNote> : null}
    </div>
  );
}
