"use client";

import { useState } from "react";
import { Boundary } from "../components/Boundary";
import { AppSurface } from "../components/AppSurface";
import { ActionButton, ConsentStatus, ErrorNote, type Failure, Gets, failureOf } from "../components/Consent";
import { post, useRelayGrant } from "../lib/client";
import type { ContractInfo, Range, Run } from "../lib/types";

const APP = "Hausly";
const PRESETS = [800, 900, 950, 1100];
const FACTOR = 3;
type RangeRun = Run<Range>;
type Verdict = { tone: "yes" | "no" | "unsure"; word: string; why: string };

const euro = (n: number) => `€${n.toLocaleString("en-GB")}`;
/** The range as Relay returned it. The lower edge is included, the upper edge is not. */
function rangeText(r: Range): string {
  if (r.from === null && r.to !== null) return `Under ${euro(r.to)}`;
  if (r.from !== null && r.to === null) return `${euro(r.from)} or more`;
  if (r.from !== null && r.to !== null) return `${euro(r.from)} to under ${euro(r.to)}`;
  return "Not known";
}

/** Hausly's own rule, worked out from the range alone. A range is not an exact figure, so the answer can be "borderline". */
function verdict(r: Range, rent: number): Verdict {
  const need = FACTOR * rent;
  if (r.from !== null && r.from >= need) return { tone: "yes", word: "Yes", why: `The whole range is at least ${euro(need)}.` };
  if (r.to !== null && r.to <= need) return { tone: "no", word: "No", why: `The whole range is below ${euro(need)}.` };
  return { tone: "unsure", word: "Borderline", why: `The range straddles ${euro(need)}. Hausly cannot tell from a range.` };
}

export function RentDemo({ registered, title, contract }: { registered: boolean; title: string; contract: ContractInfo }) {
  const consent = useRelayGrant("coach");
  const [rentText, setRentText] = useState("900");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Failure | null>(null);
  const [run, setRun] = useState<RangeRun | null>(null);

  const rent = Number(rentText);
  const valid = Number.isInteger(rent) && rent >= 200 && rent <= 5000;

  async function check() {
    if (busy || !valid) return;
    setError(null);
    const grant = consent.grantId ?? (await consent.connect());
    if (!grant) return;
    setBusy(true);
    try {
      // The rent is Hausly's own number and stays on this page. Relay is asked for the income range only.
      setRun((await post<{ run: RangeRun }>("/api/demo/coach/run", { grant_id: grant })).run);
    } catch (e) {
      setRun(null);
      setError(failureOf(consent, e));
    } finally {
      setBusy(false);
    }
  }

  if (!registered) return <ErrorNote>Income question not registered yet. Reload in a moment.</ErrorNote>;
  const v = run && valid ? verdict(run.result, rent) : null;
  return (
    <>
      <AppSurface name={APP} descriptor="Flat rental site">
        <div className="app-split">
          <section>
            <h2>Apply for this flat</h2>
            <p>Hausly&apos;s rule: income at least three times the rent.</p>
            <div className="stack s">
              <label className="field">
                <span>Monthly rent in euros</span>
                <input type="number" inputMode="numeric" min={200} max={5000} step={50} value={rentText} onChange={(e) => setRentText(e.target.value)} aria-invalid={!valid} />
              </label>
              <div className="rent-presets" role="group" aria-label="Example rents">
                {PRESETS.map((p) => (
                  <button type="button" key={p} className="btn small" aria-pressed={rent === p} onClick={() => setRentText(String(p))}>{euro(p)}</button>
                ))}
              </div>
              {valid ? null : <p className="small muted">Enter a rent between €200 and €5,000.</p>}
            </div>
            <div><ActionButton consent={consent} busy={busy} working="Checking" onClick={check}>Check my income</ActionButton></div>
            <Gets app={APP} contract={contract} />
            <ConsentStatus app={APP} consent={consent} failure={error} onForget={() => { setRun(null); setError(null); }} />
          </section>

          <div className="app-out" aria-live="polite">
            {run ? (
              <section className="stack">
                <h2>Income at least {valid ? euro(FACTOR * rent) : "three times the rent"}?</h2>
                {v ? (
                  <>
                    <p className={`reading s ${v.tone}`}>{v.word}</p>
                    <p>{v.why}</p>
                  </>
                ) : (
                  <p className="small muted">Enter a rent to see the answer.</p>
                )}
                <dl className="kv">
                  <dt>{title}</dt>
                  <dd><span className="chip person">{rangeText(run.result)}</span></dd>
                  <dt>Rent</dt>
                  <dd>{valid ? `${euro(rent)}, never sent to Relay` : "Not set"}</dd>
                </dl>
                <p className="small muted">Change the rent: same range, no new question.</p>
              </section>
            ) : (
              <p className="app-empty">Nothing checked yet.</p>
            )}
          </div>
        </div>
      </AppSurface>

      {run ? <Boundary receiver={APP} runs={[{ run }]} contract={contract} ask="Roughly how much does this person earn each month?" /> : null}
    </>
  );
}
