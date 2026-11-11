"use client";

import { useState } from "react";
import { Boundary } from "../components/Boundary";
import { AppSurface } from "../components/AppSurface";
import { ActionButton, ConsentStatus, ErrorNote, type Failure, Gets, failureOf } from "../components/Consent";
import { post, useRelayGrant } from "../lib/client";
import type { ContractInfo, Run } from "../lib/types";

const APP = "Kredito";
type Attribute = { key: string; label: string; options: { id: string; label: string }[] };
type ProfileRun = Run<{ facts: Record<string, string> }>;

/** Kredito's own rule for this demo: a pre-check needs these three facts. The other two are optional. */
const NEEDED = ["employment", "net-income", "existing-loans"];

export function LoanDemo({ title, attributes, contract }: { title: string; attributes: Attribute[]; contract: ContractInfo }) {
  const consent = useRelayGrant("assistant");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Failure | null>(null);
  const [run, setRun] = useState<ProfileRun | null>(null);

  async function start() {
    if (busy) return;
    setError(null);
    const grant = consent.grantId ?? (await consent.connect());
    if (!grant) return;
    setBusy(true);
    try {
      setRun((await post<{ run: ProfileRun }>("/api/demo/assistant/run", { grant_id: grant })).run);
    } catch (e) {
      setRun(null);
      setError(failureOf(consent, e));
    } finally {
      setBusy(false);
    }
  }

  const facts = run?.result.facts ?? {};
  const labelOf = (a: Attribute) => a.options.find((o) => o.id === facts[a.key])?.label ?? null;
  const shared = attributes.filter((a) => labelOf(a)).length;
  const missing = attributes.filter((a) => NEEDED.includes(a.key) && !labelOf(a));

  if (!attributes.length) return <ErrorNote>Form not registered yet. Reload in a moment.</ErrorNote>;
  return (
    <>
      <AppSurface name={APP} descriptor="Loan broker">
        <div className="app-split">
          <section>
            <h2>Loan pre-check</h2>
            <p>No uploads. Kredito gets only the facts you tick.</p>
            <div><ActionButton consent={consent} busy={busy} working="Fetching your facts" onClick={start}>Start my pre-check</ActionButton></div>
            <Gets app={APP} contract={contract} />
            <ConsentStatus app={APP} consent={consent} failure={error} onForget={() => { setRun(null); setError(null); }} />
          </section>

          <div className="app-out" aria-live="polite">
            {run ? (
              <section className="stack">
                <h2>{title}</h2>
                <p className="small muted">{shared} of {attributes.length} facts shared.</p>
                <dl className="kv">
                  {attributes.map((a) => {
                    const label = labelOf(a);
                    return (
                      <div key={a.key} style={{ display: "contents" }}>
                        <dt>{a.label}</dt>
                        <dd>{label ? <span className="chip person">{label}</span> : <span className="chip">not shared</span>}</dd>
                      </div>
                    );
                  })}
                </dl>
                <div className="well says">
                  <h3 className="label">Kredito says</h3>
                  {missing.length
                    ? <p>Still needed for a pre-check: {missing.map((a) => a.label.toLowerCase()).join(", ")}.</p>
                    : <p>Enough for a pre-check. Kredito can now look for offers.</p>}
                </div>
                <p className="small muted">Suggested from your documents, confirmed by you. Relay does not verify them.</p>
              </section>
            ) : (
              <p className="app-empty">Nothing shared yet.</p>
            )}
          </div>
        </div>
      </AppSurface>

      {run ? <Boundary receiver={APP} runs={[{ run }]} contract={contract} ask="The facts this person ticked on Kredito's pre-check form." /> : null}
    </>
  );
}
