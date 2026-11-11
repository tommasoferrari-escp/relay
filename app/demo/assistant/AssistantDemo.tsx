"use client";

import { useState } from "react";
import { Boundary } from "../components/Boundary";
import { AppSurface } from "../components/AppSurface";
import { ActionButton, ConsentStatus, ErrorNote, type Failure, Gets, failureOf } from "../components/Consent";
import { post, useRelayGrant } from "../lib/client";
import type { ContractInfo, Run } from "../lib/types";

const APP = "Fernweh Assistant";
type Attribute = { key: string; label: string; options: { id: string; label: string }[] };
type ProfileRun = Run<{ facts: Record<string, string> }>;

/** Greeting sentences, one per approved fact. Plain string templates, no model call. */
const LINES: Record<string, Record<string, string>> = {
  style: {
    outdoors: "I will look for trips with plenty of time outdoors.",
    city: "I will look for cities with a lot of culture.",
    beach: "I will look for quiet places by the sea.",
    food: "I will look for places known for food and wine.",
    nightlife: "I will look for places with good nightlife.",
  },
  diet: {
    none: "You have no food restrictions, so any restaurant can be on the list.",
    vegetarian: "I will only suggest places where vegetarian food is easy to find.",
    vegan: "I will only suggest places where vegan food is easy to find.",
    pescatarian: "I will only suggest places with good fish and vegetarian food.",
    halal: "I will only suggest places where halal food is easy to find.",
    "gluten-free": "I will only suggest places where gluten-free food is easy to find.",
  },
  budget: {
    low: "I will keep to budget prices.",
    mid: "I will keep to mid-range prices.",
    high: "I will include premium options.",
  },
  company: {
    solo: "I will plan for one person.",
    "partner-or-friend": "I will plan for two adults.",
    family: "I will plan for a family with kids.",
    group: "I will plan for a group.",
  },
};
const ORDER = ["home-airport", "style", "diet", "budget", "company"];

function greeting(attributes: Attribute[], facts: Record<string, string>): string[] {
  const known = attributes.filter((a) => facts[a.key] && a.options.some((o) => o.id === facts[a.key]));
  const missing = attributes.filter((a) => !known.includes(a));
  if (!known.length) return ["Welcome to Fernweh.", "You chose not to share anything, which is fine. I will ask you what I need as we go."];
  const out = ["Welcome to Fernweh. You can skip the questionnaire."];
  const sorted = [...known].sort((a, b) => (ORDER.indexOf(a.key) + 1 || 99) - (ORDER.indexOf(b.key) + 1 || 99));
  for (const a of sorted) {
    const label = a.options.find((o) => o.id === facts[a.key])!.label;
    if (a.key === "home-airport") out.push(`I will start flight searches from ${label}.`);
    else out.push(LINES[a.key]?.[facts[a.key]] ?? `${a.label}: ${label}.`);
  }
  if (missing.length) out.push(`You did not share ${missing.map((a) => a.label.toLowerCase()).join(", ")}, so I will ask when it matters.`);
  return out;
}

export function AssistantDemo({ title, attributes, contract }: { title: string; attributes: Attribute[]; contract: ContractInfo }) {
  const consent = useRelayGrant("assistant");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Failure | null>(null);
  const [run, setRun] = useState<ProfileRun | null>(null);

  async function skip() {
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

  if (!attributes.length) return <ErrorNote>The profile form is not registered yet. Reload the page in a moment.</ErrorNote>;
  return (
    <>
      <AppSurface name={APP} descriptor="AI travel assistant">
        <div className="app-split">
          <section>
            <h2>Before we plan your first trip</h2>
            <p>Fernweh usually starts with {attributes.length} questions: {attributes.map((a) => a.label.toLowerCase()).join(", ")}. You can skip them and let Relay pass on only the answers you approve.</p>
            <div><ActionButton consent={consent} busy={busy} working="Fetching your approved answers" onClick={skip}>Skip the questionnaire</ActionButton></div>
            <Gets app={APP} contract={contract} />
            <ConsentStatus app={APP} consent={consent} failure={error} onForget={() => { setRun(null); setError(null); }} />
          </section>

          <div className="app-out" aria-live="polite">
            {run ? (
              <section className="stack">
                <h2>{title}</h2>
                <p className="small muted">{shared} of {attributes.length} answers shared. The assistant sees nothing for the rest.</p>
                <div className="stack s">
                  <h3 className="label">What the assistant now knows</h3>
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
                </div>
                <div className="well says">
                  <h3 className="label">Fernweh Assistant says</h3>
                  {greeting(attributes, facts).map((line) => <p key={line}>{line}</p>)}
                </div>
              </section>
            ) : (
              <p className="app-empty">Nothing shared yet. The answers you approve and the assistant&apos;s briefing show here.</p>
            )}
          </div>
        </div>
      </AppSurface>

      {run ? <Boundary receiver={APP} runs={[{ run }]} contract={contract} ask="The answers this person ticked on Fernweh's registered form." /> : null}
    </>
  );
}
