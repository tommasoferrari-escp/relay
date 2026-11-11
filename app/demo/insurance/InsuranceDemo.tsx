"use client";

import { useState } from "react";
import { Boundary } from "../components/Boundary";
import { AppSurface } from "../components/AppSurface";
import { ActionButton, ConsentStatus, ErrorNote, type Failure, Gets, failureOf } from "../components/Consent";
import { post, useRelayGrant } from "../lib/client";
import type { ContractInfo, Run } from "../lib/types";

const APP = "Tarifa";
type Tariff = { id: string; label: string; description: string };
type RankRun = Run<{ ranking: string[] }>;

export function InsuranceDemo({ title, tariffs, contract }: { title: string; tariffs: Tariff[]; contract: ContractInfo }) {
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

  const ranking = (run?.result.ranking ?? []).filter((id) => tariffs.some((t) => t.id === id));
  const rankOf = (id: string) => ranking.indexOf(id) + 1; // 0 when not in the top three
  const ordered = run ? [...tariffs].sort((a, b) => (rankOf(a.id) || 99) - (rankOf(b.id) || 99)) : tariffs;
  const top = ranking.map((id) => tariffs.find((t) => t.id === id)!.label);

  if (!tariffs.length) return <ErrorNote>Tariff list not registered yet. Reload in a moment.</ErrorNote>;
  return (
    <>
      <AppSurface name={APP} descriptor="Insurance comparison site">
        <div className="app-split">
          <section>
            <h2>{title}</h2>
            <p>Skip the health questionnaire. Tarifa learns the order, not the reasons.</p>
            <div><ActionButton consent={consent} busy={busy} working="Ranking" onClick={rank}>Find my tariffs</ActionButton></div>
            <Gets app={APP} contract={contract} />
            <ConsentStatus app={APP} consent={consent} failure={error} onForget={() => { setRun(null); setError(null); }} />
          </section>

          <div className="app-out">
            <p className="small muted" aria-live="polite">
              {run
                ? `Your top three: ${top.join(", ")}. Tarifa got the order only.`
                : "Tarifa's usual order."}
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

      {run ? <Boundary receiver={APP} runs={[{ run }]} contract={contract} ask="Which three of Tarifa's eight tariffs fit this person best?" /> : null}
    </>
  );
}
