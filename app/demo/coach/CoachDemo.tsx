"use client";

import { useState } from "react";
import { Boundary } from "../components/Boundary";
import { AppSurface } from "../components/AppSurface";
import { ActionButton, ConsentStatus, ErrorNote, type Failure, Gets, failureOf } from "../components/Consent";
import { capital, post, rangeWords, useRelayGrant } from "../lib/client";
import type { ContractInfo, Range, Run } from "../lib/types";

const APP = "Pennywise";
type Total = { id: string; title: string };
type RangeRun = Run<Range>;

/** One plain sentence of coaching per card. It only ever uses the range, because the range is all Pennywise has. */
function advice(id: string, r: Range, all: Record<string, RangeRun>): string {
  const b = r.bucket;
  switch (id) {
    case "groceries":
      if (b <= 1) return "Lower ranges. Nothing to change.";
      if (b === 2) return "Middle range. A weekly meal plan keeps it there.";
      return "Upper ranges. Try one main shop a week.";
    case "eating-out":
      if (b <= 1) return "A small part of your budget. Enjoy it.";
      if (b === 2) return "Middle range. Set a monthly limit.";
      return "This adds up. Cook at home two more evenings a week.";
    case "subscriptions":
      if (b <= 1) return "Lean. Check again in six months.";
      if (b === 2) return "Cancel anything unused in the last month.";
      return "A lot. Keep only what you use every week.";
    case "total-spend":
      if (b <= 1) return "Lower ranges overall.";
      if (b <= 3) return "Middle ranges. The other cards show where to look.";
      return "Upper ranges. Set one limit for next month.";
    case "income": {
      const spend = all["total-spend"]?.result;
      if (!spend) return "Use this range to set a savings target.";
      if (spend.to !== null && r.from !== null && spend.to <= r.from) return "Spending sits below income, so there is room to save.";
      if (spend.from !== null && r.to !== null && spend.from >= r.to) return "Spending sits above income. Start with the largest card.";
      return "Spending and income overlap. Track one month closely.";
    }
    default:
      return "";
  }
}

export function CoachDemo({ totals, contract }: { totals: Total[]; contract: ContractInfo }) {
  const consent = useRelayGrant("coach");
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const [error, setError] = useState<Failure | null>(null);
  const [runs, setRuns] = useState<Record<string, RangeRun>>({});
  const [started, setStarted] = useState(false);

  async function check() {
    if (busy) return;
    setError(null);
    const grant = consent.grantId ?? (await consent.connect());
    if (!grant) return;
    setBusy(true);
    setStarted(true);
    setRuns({});
    try {
      // One call per total, one after another, exactly as a small backend would do it.
      for (const t of totals) {
        setCurrent(t.id);
        const r = await post<{ run: RangeRun }>("/api/demo/coach/run", { grant_id: grant, aggregate: t.id });
        setRuns((prev) => ({ ...prev, [t.id]: r.run }));
      }
    } catch (e) {
      setError(failureOf(consent, e));
    } finally {
      setCurrent(null);
      setBusy(false);
    }
  }

  function reset() {
    setRuns({});
    setStarted(false);
    setError(null);
  }

  const done = totals.filter((t) => runs[t.id]);
  if (!totals.length) return <ErrorNote>Totals not registered yet. Reload in a moment.</ErrorNote>;
  return (
    <>
      <AppSurface name={APP} descriptor="Budgeting coach">
        <div className="app-split">
          <section>
            <h2>Your monthly check-up</h2>
            <p>Five totals, averaged over the last three months.</p>
            <div><ActionButton consent={consent} busy={busy} working="Checking" onClick={check}>Check my spending</ActionButton></div>
            <Gets app={APP} contract={contract} />
            <ConsentStatus app={APP} consent={consent} failure={error} onForget={reset} />
          </section>

          <div className="app-out">
            {started ? (
              <section className="stack">
                <h2>Your ranges</h2>
                <p className="small muted" aria-live="polite">
                  {busy ? `${done.length} of ${totals.length} checked.` : done.length === totals.length ? "All five checked." : `Stopped after ${done.length} of ${totals.length}.`}
                </p>
                <ul className="ruled">
                  {totals.map((t) => {
                    const run = runs[t.id];
                    return (
                      <li className="total" key={t.id}>
                        <span className="label">{t.title}</span>
                        {run ? (
                          <>
                            <span className="reading s">{capital(rangeWords(run.result))}<small>euros a month</small></span>
                            <p className="small muted">{advice(t.id, run.result, runs)}</p>
                          </>
                        ) : current === t.id ? (
                          <p className="row small muted"><span className="spin" aria-hidden="true" />Asking Relay</p>
                        ) : (
                          <p className="small muted">{busy ? "Waiting" : "Not checked"}</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : (
              <p className="app-empty">Nothing checked yet.</p>
            )}
          </div>
        </div>
      </AppSurface>

      {done.length ? <Boundary receiver={APP} runs={done.map((t) => ({ label: t.title, run: runs[t.id] }))} contract={contract} ask="Five monthly totals, each as a rough range." /> : null}
    </>
  );
}
