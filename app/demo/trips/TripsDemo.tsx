"use client";

import { useState } from "react";
import { Boundary } from "../components/Boundary";
import { AppSurface } from "../components/AppSurface";
import { ActionButton, ConsentStatus, ErrorNote, type Failure, Gets, failureOf } from "../components/Consent";
import { post, useRelayGrant } from "../lib/client";
import type { ContractInfo, Run } from "../lib/types";

const APP = "Weekender";
type Trip = { id: string; label: string; description: string };
type RankRun = Run<{ ranking: string[] }>;

export function TripsDemo({ title, trips, contract }: { title: string; trips: Trip[]; contract: ContractInfo }) {
  const consent = useRelayGrant("trips");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Failure | null>(null);
  const [run, setRun] = useState<RankRun | null>(null);

  async function rank() {
    if (busy) return;
    setError(null);
    const grant = consent.grantId ?? (await consent.connect());
    if (!grant) return;
    setBusy(true);
    try {
      setRun((await post<{ run: RankRun }>("/api/demo/trips/run", { grant_id: grant })).run);
    } catch (e) {
      setRun(null);
      setError(failureOf(consent, e));
    } finally {
      setBusy(false);
    }
  }

  const ranking = (run?.result.ranking ?? []).filter((id) => trips.some((t) => t.id === id));
  const rankOf = (id: string) => ranking.indexOf(id) + 1; // 0 when not in the top three
  const ordered = run ? [...trips].sort((a, b) => (rankOf(a.id) || 99) - (rankOf(b.id) || 99)) : trips;
  const top = ranking.map((id) => trips.find((t) => t.id === id)!.label);

  if (!trips.length) return <ErrorNote>The trip list is not registered yet. Reload the page in a moment.</ErrorNote>;
  return (
    <>
      <AppSurface name={APP} descriptor="Weekend trip ideas">
        <div className="app-split">
          <section>
            <h2>{title}</h2>
            <div><ActionButton consent={consent} busy={busy} working="Ranking the trips" onClick={rank}>Rank these for me</ActionButton></div>
            <Gets app={APP} contract={contract} />
            <ConsentStatus app={APP} consent={consent} failure={error} onForget={() => { setRun(null); setError(null); }} />
          </section>

          <div className="app-out">
            <p className="small muted" aria-live="polite">
              {run
                ? `Your top three, best first: ${top.join(", ")}. The other trips are dimmed. Weekender got the order only, not the reasons.`
                : "All eight trips, in the order Weekender lists them for everyone."}
            </p>
            <ul className="ruled">
              {ordered.map((t) => {
                const r = rankOf(t.id);
                return (
                  <li key={t.id} className={run && !r ? "ranked rest" : "ranked"}>
                    <span className="rank">{r ? <span role="img" aria-label={`Number ${r} for you`}>{r}</span> : null}</span>
                    <h3>{t.label}</h3>
                    <p className="small muted">{t.description}</p>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </AppSurface>

      {run ? <Boundary receiver={APP} runs={[{ run }]} contract={contract} ask="Which three of Weekender's eight registered trip ideas suit this person best?" /> : null}
    </>
  );
}
