"use client";

import { useState } from "react";
import { Boundary } from "../components/Boundary";
import { ActionButton, ConsentStatus, Gets } from "../components/Consent";
import { post, useRelayGrant } from "../lib/client";
import type { ContractInfo, Run } from "../lib/types";

const APP = "Weekender";
type Trip = { id: string; label: string; description: string };
type RankRun = Run<{ ranking: string[] }>;

export function TripsDemo({ title, trips, contract }: { title: string; trips: Trip[]; contract: ContractInfo }) {
  const consent = useRelayGrant("trips");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
      setError(consent.explain(e));
    } finally {
      setBusy(false);
    }
  }

  const ranking = (run?.result.ranking ?? []).filter((id) => trips.some((t) => t.id === id));
  const rankOf = (id: string) => ranking.indexOf(id) + 1; // 0 when not in the top three
  const ordered = run ? [...trips].sort((a, b) => (rankOf(a.id) || 99) - (rankOf(b.id) || 99)) : trips;
  const top = ranking.map((id) => trips.find((t) => t.id === id)!.label);

  if (!trips.length) return <p className="err" role="alert">The trip list is not registered yet. Reload the page in a moment.</p>;
  return (
    <>
      <section>
        <h2>{title}</h2>
        <div className="row" style={{ margin: "12px 0" }}>
          <ActionButton consent={consent} busy={busy} working="Ranking the trips" onClick={rank}>Rank these for me</ActionButton>
        </div>
        <ConsentStatus app={APP} consent={consent} onForget={() => { setRun(null); setError(null); }} />
        {error ? <p className="err" role="alert">{error}</p> : null}
        <p className="sm muted" aria-live="polite" style={{ margin: "10px 0" }}>
          {run
            ? `Your top three, best first: ${top.join(", ")}. The other trips are dimmed. Weekender got the order only, not the reasons.`
            : "All eight trips, in the order Weekender lists them for everyone."}
        </p>
        <ul className="grid g4" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {ordered.map((t) => {
            const r = rankOf(t.id);
            return (
              <li key={t.id} className={r ? "card green" : "card"} style={run && !r ? { opacity: 0.55 } : undefined}>
                {r ? <p style={{ margin: "0 0 8px" }}><span className="pill p-k" role="img" aria-label={`Number ${r} for you`}>{r}</span></p> : null}
                <h3>{t.label}</h3>
                <p>{t.description}</p>
              </li>
            );
          })}
        </ul>
        <Gets app={APP} contract={contract} />
      </section>

      {run ? <Boundary receiver={APP} runs={[{ run }]} contract={contract} /> : null}
    </>
  );
}
