"use client";

import { useState } from "react";
import { Boundary } from "../components/Boundary";
import { ActionButton, ConsentStatus, Gets } from "../components/Consent";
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
      if (b <= 1) return "Groceries are in the lower ranges. Nothing to change here.";
      if (b === 2) return "Groceries are in the middle range. A weekly meal plan helps keep it there.";
      return "Groceries are in the upper ranges. Try a shopping list and one main shop a week.";
    case "eating-out":
      if (b <= 1) return "Eating out is a small part of your budget. Enjoy it.";
      if (b === 2) return "Eating out is in the middle range. A monthly limit stops it from creeping up.";
      return "Eating out adds up for you. Cooking at home two more evenings a week would free up money.";
    case "subscriptions":
      if (b <= 1) return "Your subscriptions are lean. Check them again in six months.";
      if (b === 2) return "Worth a quick look. Cancel anything you have not used in the last month.";
      return "That is a lot in subscriptions. List them all and keep only the ones you use every week.";
    case "total-spend":
      if (b <= 1) return "Your overall spending is in the lower ranges.";
      if (b <= 3) return "Your overall spending is in the middle ranges. The other cards show where to look first.";
      return "Your overall spending is in the upper ranges. Pick the highest card and set one limit for next month.";
    case "income": {
      const spend = all["total-spend"]?.result;
      if (!spend) return "Use this range to set a monthly savings target.";
      if (spend.to !== null && r.from !== null && spend.to <= r.from) return "Your spending range sits below your income range, so there is room to save each month.";
      if (spend.from !== null && r.to !== null && spend.from >= r.to) return "Your spending range sits above your income range. Start with the largest spending card.";
      return "Your spending and income ranges overlap. Ranges alone cannot show whether you are saving, so track one month closely.";
    }
    default:
      return "";
  }
}

export function CoachDemo({ totals, contract }: { totals: Total[]; contract: ContractInfo }) {
  const consent = useRelayGrant("coach");
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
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
      setError(consent.explain(e));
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
  if (!totals.length) return <p className="err" role="alert">The totals are not registered yet. Reload the page in a moment.</p>;
  return (
    <>
      <section>
        <h2>Your monthly check-up</h2>
        <div className="card" style={{ marginTop: 12 }}>
          <p>Pennywise looks at five totals: {totals.map((t) => t.title.toLowerCase()).join(", ")}. Each is an average over the last three months.</p>
          <ActionButton consent={consent} busy={busy} working="Checking your totals" onClick={check}>Check my spending</ActionButton>
          <Gets app={APP} contract={contract} />
          <ConsentStatus app={APP} consent={consent} onForget={reset} />
          {error ? <p className="err" role="alert">{error}</p> : null}
        </div>
      </section>

      {started ? (
        <section>
          <h2>What Pennywise can tell you</h2>
          <p className="muted" aria-live="polite">
            {busy ? `Checked ${done.length} of ${totals.length} totals.` : done.length === totals.length ? "All five totals checked." : `Stopped after ${done.length} of ${totals.length} totals.`}
          </p>
          <ul className="grid g3" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {totals.map((t) => {
              const run = runs[t.id];
              return (
                <li className={run ? "card top" : "card"} key={t.id}>
                  <p className="lab">{t.title}</p>
                  {run ? (
                    <>
                      <p className="big">{capital(rangeWords(run.result))}</p>
                      <p className="sm">euros a month</p>
                      <p>{advice(t.id, run.result, runs)}</p>
                    </>
                  ) : current === t.id ? (
                    <p><span className="spin" aria-hidden="true" /> Asking Relay</p>
                  ) : (
                    <p>{busy ? "Waiting" : "Not checked"}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {done.length ? <Boundary receiver={APP} runs={done.map((t) => ({ label: t.title, run: runs[t.id] }))} contract={contract} /> : null}
    </>
  );
}
