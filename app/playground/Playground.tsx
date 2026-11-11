"use client";

import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/app/components/Icon";
import { type Consent, DemoApiError, type PersonalSlug, capital, rangeWords, useRelayGrant } from "@/app/demo/lib/client";
import type { ContractInfo, Range, Run } from "@/app/demo/lib/types";

export type QId = "slots" | "rank" | "check" | "totals" | "profile";
type Item = { id: string; title: string };
type Attribute = { key: string; label: string; options: { id: string; label: string }[] };
type Data = {
  contracts: Record<QId, ContractInfo>;
  trips: { id: string; label: string }[];
  totals: Item[];
  checks: Item[];
  orders: string[];
  attributes: Attribute[];
};

type Question = { id: QId; tone: "amber" | "violet" | "blue" | "green" | "rose"; icon: IconName; title: string; line: string; ask: string; app: string; what: string; slug?: PersonalSlug };

/** The five kinds of question Relay answers. Each one runs against the made-up demo app that registered it. */
const QUESTIONS: Question[] = [
  { id: "slots", tone: "amber", icon: "calendar", title: "Free times", line: "Up to three times when the person is free.", ask: "When are you free for a lesson?", app: "Luma Tutoring", what: "a tutoring site", slug: "booking" },
  { id: "rank", tone: "violet", icon: "file", title: "Ranking", line: "The app's own options, top three in order.", ask: "Which of our trips would suit you best?", app: "Weekender", what: "a travel site", slug: "trips" },
  { id: "check", tone: "blue", icon: "database", title: "Yes or no check", line: "Yes or no about one record, with a reason code.", ask: "Can this order be refunded?", app: "Northwind Support", what: "a shop's AI support agent" },
  { id: "totals", tone: "green", icon: "bank", title: "Totals as ranges", line: "A rough range, never the exact figure.", ask: "Roughly how much do you spend each month?", app: "Pennywise", what: "a budgeting coach", slug: "coach" },
  { id: "profile", tone: "rose", icon: "person", title: "Profile facts", line: "Only the facts the person ticks.", ask: "What should I know before planning your trip?", app: "Fernweh Assistant", what: "an AI travel assistant", slug: "assistant" },
];

/** A question Northwind never registered. Sent to Relay like any other, so the refusal that comes back is Relay's own. */
const UNREGISTERED: Item = { id: "customer-address", title: "What is this customer's home address?" };

type Inputs = { minutes: number; days: number; orderId: string; check: string; total: string };

const FALLBACK_ZONE = "Europe/Berlin";
const ZONE = /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/;
function todayIn(zone: string): string {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); } catch { return todayIn(FALLBACK_ZONE); }
}

/** The `input` the app's server sends to Relay for this question. Mirrors what the demo backend builds from the same choices. */
function inputOf(id: QId, v: Inputs, zone: string): Record<string, unknown> {
  switch (id) {
    case "slots": return { date_from: todayIn(zone), window_days: v.days, slot_minutes: v.minutes, days: "weekdays", timezone: zone };
    case "rank": return { candidate_set: "weekend-trips", top_k: 3 };
    case "check": return { check: v.check, params: { order_id: v.orderId.trim().toUpperCase() } };
    case "totals": return { aggregate: v.total };
    case "profile": return { profile: "traveller" };
  }
}
const OPERATION: Record<QId, string> = { slots: "find_slots", rank: "rank_options", check: "check", totals: "aggregate", profile: "profile" };

/** What this page posts to the demo backend, which adds the app's API key and calls Relay's public API. */
function backendCall(id: QId, v: Inputs, zone: string, grant: string | null): { path: string; body: Record<string, unknown> } {
  switch (id) {
    case "slots": return { path: "/api/demo/booking/run", body: { grant_id: grant, slot_minutes: v.minutes, window_days: v.days, timezone: zone } };
    case "rank": return { path: "/api/demo/trips/run", body: { grant_id: grant } };
    case "check": return { path: "/api/playground/check", body: { order_id: v.orderId, check: v.check } };
    case "totals": return { path: "/api/demo/coach/run", body: { grant_id: grant, aggregate: v.total } };
    case "profile": return { path: "/api/demo/assistant/run", body: { grant_id: grant } };
  }
}

type Call = { n: number; at: number; label: string; inputKey: string; status: number; body: unknown; run: Run | null; error: { code: string; message: string } | null };

/** Codes that mean Relay itself said no. Anything else is a call that did not go through. */
const REFUSED: Record<string, string> = {
  unknown_check: "Northwind never registered this question, so Relay will not answer it. Nothing was read and nothing was given out.",
  invalid_params: "The order id is not in the format Northwind registered: NW, a dash and four digits. Relay stopped before reading anything.",
  budget_exhausted: "The limit for this month is used up. Relay refused before reading anything. Questions it already answered still come back as saved answers.",
  over_contract_limit: "This question could give out more than the rules allow in one answer, so Relay refused it.",
  not_in_grant: "The approval does not cover this question, so Relay refused it.",
  operation_not_granted: "The approval does not cover this kind of question, so Relay refused it.",
  definition_changed: "The question changed after it was approved, so Relay refused it. Run again to approve the new version.",
  grant_revoked: "This approval was stopped, so Relay no longer answers. Run again to approve again.",
  grant_expired: "This approval has run out, so Relay no longer answers. Run again to approve again.",
  grant_not_found: "Relay does not know this approval any more. Run again to approve again.",
};

/** Reason codes Northwind registered, as sentences. The code is all that comes back, so the sentence adds nothing new. */
const REASONS: Record<string, Record<string, string>> = {
  "order-refundable": { ok: "It was delivered in the last 30 days and is not a final sale item.", not_delivered_yet: "It has not been delivered yet.", final_sale_item: "It is a final sale item.", outside_30_day_window: "It was delivered more than 30 days ago." },
  "order-cancellable": { ok: "It is still being processed.", already_shipped: "It is no longer being processed, so it is too late to cancel." },
  "needs-manager": { ok: "The order total is 200 euros or more.", below_200_eur: "The order total is below 200 euros." },
};

async function send(path: string, data: unknown): Promise<{ status: number; body: unknown }> {
  let res: Response;
  try {
    res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data), cache: "no-store" });
  } catch {
    return { status: 0, body: null };
  }
  return { status: res.status, body: await res.json().catch(() => null) };
}
const isRun = (v: unknown): v is Run => !!v && typeof v === "object" && typeof (v as Run).receipt_id === "string" && typeof (v as Run).budget?.calls_left === "number" && "result" in v;

const pretty = (v: unknown) => JSON.stringify(v, null, 2);
const clock = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const dayOf = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
/** Share of this month's limit that is left: the tighter of the two counters Relay keeps. */
const shareLeft = (run: Run, c: ContractInfo) => Math.max(0, Math.min(1, run.budget.bits_left / c.bits_per_30_days, run.budget.calls_left / c.calls_per_30_days));
const percent = (f: number) => `${Math.floor(f * 1000) / 10}%`;

export function Playground(data: Data) {
  const [active, setActive] = useState<QId>("slots");
  const [inputs, setInputs] = useState<Inputs>({ minutes: 60, days: 7, orderId: data.orders[0] ?? "NW-1001", check: data.checks[0]?.id ?? "order-refundable", total: data.totals[0]?.id ?? "groceries" });
  const [calls, setCalls] = useState<Record<QId, Call[]>>({ slots: [], rank: [], check: [], totals: [], profile: [] });
  const question = QUESTIONS.find((x) => x.id === active)!;

  const bench = {
    data, question, inputs,
    change: (patch: Partial<Inputs>) => setInputs((v) => ({ ...v, ...patch })),
    calls: calls[active],
    record: (call: Omit<Call, "n">) => setCalls((all) => ({ ...all, [active]: [...all[active], { ...call, n: all[active].length + 1 }] })),
    clear: () => setCalls((all) => ({ ...all, [active]: [] })),
  };

  return (
    <div className={`d-tray pg tone-${question.tone}`}>
      <section className="pg-pane pg-pick" aria-labelledby="pg-pick-h">
        <h2 className="pg-h" id="pg-pick-h">Pick a question</h2>
        <div className="pg-list" role="group" aria-labelledby="pg-pick-h">
          {QUESTIONS.map((x) => (
            <button type="button" key={x.id} className={`pg-q tone-${x.tone}`} aria-pressed={x.id === active} onClick={() => setActive(x.id)}>
              <span className="pg-ico"><Icon name={x.icon} /></span>
              <span className="pg-q-t">{x.title}</span>
              <span className="pg-q-d">{x.line}</span>
              <span className="pg-q-who">{x.slug ? <><Icon name="person" className="s" />A person approves</> : <><Icon name="lock" className="s" />Company policy applies</>}</span>
            </button>
          ))}
        </div>
      </section>
      {question.slug ? <PersonBench key={question.id} slug={question.slug} {...bench} /> : <Bench key={question.id} gate={null} {...bench} />}
    </div>
  );
}

type BenchProps = { data: Data; question: Question; inputs: Inputs; change: (patch: Partial<Inputs>) => void; calls: Call[]; record: (call: Omit<Call, "n">) => void; clear: () => void };

/** A question a person approves: the existing demo flow. The Relay window opens once, in the page, with sample data ready. */
function PersonBench({ slug, ...rest }: BenchProps & { slug: PersonalSlug }) {
  const gate = useRelayGrant(slug);
  return <Bench gate={gate} {...rest} />;
}

function Bench({ gate, data, question, inputs, change, calls, record, clear }: BenchProps & { gate: Consent | null }) {
  const [zone, setZone] = useState(FALLBACK_ZONE);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    try {
      const z = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (z && z.length <= 40 && ZONE.test(z)) setZone(z);
    } catch { /* keep the fallback */ }
  }, []);

  const id = question.id;
  const contract = data.contracts[id];
  const operation = OPERATION[id];
  const input = inputOf(id, inputs, zone);
  const inputKey = JSON.stringify(input);
  const last = calls[calls.length - 1] ?? null;
  const same = !!last && last.inputKey === inputKey;
  const checkTitle = (cid: string) => [...data.checks, UNREGISTERED].find((c) => c.id === cid)?.title ?? cid;

  const label = (() => {
    switch (id) {
      case "slots": return `${inputs.minutes} minute lesson, next ${inputs.days} days`;
      case "rank": return `Top three of ${data.trips.length} trips`;
      case "check": return `${checkTitle(inputs.check)} ${inputs.orderId.trim().toUpperCase()}`;
      case "totals": return data.totals.find((t) => t.id === inputs.total)?.title ?? inputs.total;
      case "profile": return "Travel basics";
    }
  })();

  async function run() {
    if (busy) return;
    let grant: string | null = null;
    if (gate) {
      grant = gate.grantId ?? (await gate.connect());
      if (!grant) return;
    }
    setBusy(true);
    const { path, body } = backendCall(id, inputs, zone, grant);
    const r = await send(path, body);
    setBusy(false);
    const reply = r.body as { run?: unknown; error?: { code?: unknown; message?: unknown } } | null;
    if (r.status === 200 && isRun(reply?.run)) {
      record({ at: Date.now(), label, inputKey, status: r.status, body: reply!.run, run: reply!.run as Run, error: null });
      return;
    }
    const code = typeof reply?.error?.code === "string" ? reply.error.code : r.status === 0 ? "network" : "error";
    const message = typeof reply?.error?.message === "string" ? reply.error.message : r.status === 0 ? "Could not reach the server. Check your connection and try again." : "The request failed. Try again.";
    record({ at: Date.now(), label, inputKey, status: r.status, body: r.body, run: null, error: { code, message } });
    // When Relay says the approval is gone, forget it here so the next run opens the window again.
    if (gate) gate.explain(new DemoApiError(code, message));
  }

  async function stop() {
    if (gate && (await gate.forget())) clear();
  }

  const waiting = gate ? (gate.phase === "waiting" || gate.phase === "linking") : false;
  const blocked = busy || (gate ? !gate.loaded || gate.phase !== "idle" : false);
  const runLabel = waiting ? "Waiting for your answer in the Relay window" : busy ? "Asking Relay" : gate && !gate.grantId ? "Approve and run" : calls.length ? "Ask again" : "Run";
  const answers = calls.filter((c) => c.run);
  const lastRun = [...calls].reverse().find((c) => c.run)?.run ?? null;

  return (
    <>
      <section className="pg-pane" aria-labelledby="pg-in-h">
        <h2 className="pg-h" id="pg-in-h">Set the inputs</h2>
        <p className="small muted">{question.app} is a made-up company: {question.what}. It asks: <b>{question.ask}</b></p>

        {id === "slots" ? (
          <div className="pg-fields">
            <label className="field">
              <span>Lesson length</span>
              <select value={inputs.minutes} onChange={(e) => change({ minutes: Number(e.target.value) })}>
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
                <option value={60}>60 minutes</option>
              </select>
            </label>
            <label className="field">
              <span>How far ahead</span>
              <select value={inputs.days} onChange={(e) => change({ days: Number(e.target.value) })}>
                <option value={3}>The next 3 days</option>
                <option value={7}>The next 7 days</option>
                <option value={14}>The next 14 days</option>
              </select>
            </label>
          </div>
        ) : null}

        {id === "rank" ? (
          <div className="stack s">
            <span className="label">The {data.trips.length} options Weekender registered</span>
            <ul className="pg-options">{data.trips.map((t) => <li key={t.id}>{t.label}</li>)}</ul>
            <p className="small muted">Nothing to set: the app can only ask about its own list.</p>
          </div>
        ) : null}

        {id === "check" ? (
          <>
            <div className="stack s">
              <span className="label" id="pg-orders">Sample orders</span>
              <div className="pg-orders" role="group" aria-labelledby="pg-orders">
                {data.orders.map((o) => (
                  <button type="button" key={o} className="btn small" aria-pressed={inputs.orderId.trim().toUpperCase() === o} onClick={() => change({ orderId: o })}><span className="measured">{o}</span></button>
                ))}
              </div>
            </div>
            <div className="pg-fields">
              <label className="field">
                <span>Order id</span>
                <input type="text" value={inputs.orderId} onChange={(e) => change({ orderId: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter" && !blocked) run(); }} maxLength={12} autoComplete="off" spellCheck={false} />
              </label>
              <label className="field">
                <span>Question</span>
                <select value={inputs.check} onChange={(e) => change({ check: e.target.value })}>
                  {data.checks.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  <option value={UNREGISTERED.id}>{UNREGISTERED.title} (never registered)</option>
                </select>
              </label>
            </div>
            <div className="notice">
              <Icon name="info" />
              <div className="stack s">
                <span>See Relay say no. Either of these is refused, and nothing is given out:</span>
                <div className="row">
                  <button type="button" className="btn small" onClick={() => change({ check: UNREGISTERED.id })}>Ask for the home address</button>
                  <button type="button" className="btn small" onClick={() => change({ orderId: "NW-12" })}>Use a malformed order id</button>
                </div>
              </div>
            </div>
          </>
        ) : null}

        {id === "totals" ? (
          <div className="pg-fields">
            <label className="field">
              <span>Which total</span>
              <select value={inputs.total} onChange={(e) => change({ total: e.target.value })}>
                {data.totals.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
            </label>
          </div>
        ) : null}

        {id === "profile" ? (
          <div className="stack s">
            <span className="label">The form Fernweh registered</span>
            <ul className="pg-options">{data.attributes.map((a) => <li key={a.key}>{a.label}</li>)}</ul>
            <p className="small muted">Nothing to set here. The person ticks which answers to pass on in the Relay window.</p>
          </div>
        ) : null}

        <ul className="marks small">
          <li><Icon name="check" className="s ok" /><span><b>Comes back</b> <span className="muted">{contract.gets}</span></span></li>
          <li><Icon name="x" className="s bad" /><span><b>Never comes back</b> <span className="muted">{contract.never_sees}</span></span></li>
        </ul>

        <div className="stack s">
          <span className="label">The request the app&apos;s server sends to Relay</span>
          <p className="small"><span className="chip cool">POST</span> <span className="measured">/api/v1/operations/{operation}</span></p>
          <pre className="pg-json" suppressHydrationWarning>{pretty({ grant_id: gate?.grantId ?? "gr_...", input })}</pre>
          <p className="small muted">
            {gate
              ? gate.grantId ? "The grant id stands for your approval. It is useless without the app's secret key." : "The grant id stands for the approval. It is filled in once you approve."
              : "The grant id stands for Northwind's policy. Here it stays on the server."}
          </p>
        </div>
      </section>

      <section className="pg-pane pg-out" aria-labelledby="pg-out-h">
        <h2 className="pg-h" id="pg-out-h">Run it</h2>
        <div className="stack s">
          <button type="button" className="btn primary big pg-run" onClick={run} disabled={blocked} aria-busy={busy || waiting}>
            {busy || waiting ? <span className="spin" aria-hidden="true" /> : null}{runLabel}{!busy && !waiting && calls.length && !(gate && !gate.grantId) ? <Icon name="refresh" className="s" /> : null}
          </button>
          {gate ? (
            gate.grantId ? (
              <p className="small pg-status">
                <span className="chip person">Approved</span>
                <span className="muted grow">{question.app} can keep asking without a new window.</span>
                <button type="button" className="btn small quiet" onClick={stop} disabled={gate.phase !== "idle" || busy} aria-busy={gate.phase === "forgetting"}>
                  {gate.phase === "forgetting" ? <><span className="spin" aria-hidden="true" />Stopping</> : "Stop access"}
                </button>
              </p>
            ) : (
              <p className="small muted">A Relay window opens once, with sample data ready. After that {question.app} can keep asking.</p>
            )
          ) : (
            <p className="small pg-status"><span className="chip cool">Company policy</span><span className="muted grow">No window. Northwind decided in advance what its agent may ask about its own data.</span></p>
          )}
          {last?.run && same ? <p className="small muted">Same inputs as the last call, so expect the saved answer and no change to the limit. Change an input for a fresh answer.</p> : null}
          <div aria-live="polite">{gate?.notice ? <p className="small muted">{gate.notice}</p> : null}</div>
          {gate?.error ? <p className="notice bad" role="alert"><Icon name="alert" /><span>{gate.error}</span></p> : null}
        </div>

        <div className="pg-result" aria-live="polite">
          {!last ? (
            <p className="pg-empty">Nothing asked yet. The answer, the exact response and the limit show here.</p>
          ) : last.run ? (
            <>
              <div className="pg-answer">
                <span className="label">Answer to: {last.label}</span>
                <Answer id={id} call={last} data={data} />
              </div>
              <dl className="pg-facts">
                <div>
                  <dt>Receipt</dt>
                  <dd><span className="measured instrument">{last.run.receipt_id}</span></dd>
                </div>
                <div>
                  <dt>Answer</dt>
                  <dd>{last.run.cached ? <span className="chip">Saved answer</span> : <span className="chip cool">Fresh answer</span>} <span className="small muted">{last.run.cached ? "Asked before, so nothing new was given out and the limit did not move." : "Worked out now and counted against the limit."}</span></dd>
                </div>
                <div>
                  <dt>Limit left this month</dt>
                  <dd>
                    <Meter share={shareLeft(last.run, contract)} />
                    <span className="measured instrument">{last.run.budget.calls_left} of {contract.calls_per_30_days} answers, {last.run.budget.bits_left} of {contract.bits_per_30_days} bits</span>
                    <ResetNote iso={last.run.budget.resets_at} />
                  </dd>
                </div>
              </dl>
            </>
          ) : (
            <div className="notice bad pg-refusal" role="alert">
              <Icon name={REFUSED[last.error!.code] ? "lock" : "alert"} />
              <div className="stack s">
                <strong className="pg-big">{REFUSED[last.error!.code] ? "Relay refused" : "The call did not go through"}</strong>
                <p>{REFUSED[last.error!.code] ?? last.error!.message}</p>
                <p className="small muted">Asked: {last.label}</p>
              </div>
            </div>
          )}
          {last ? (
            <div className="stack s">
              <span className="label">The exact response{last.status ? <> <span className="chip">{`HTTP ${last.status}`}</span></> : null}</span>
              <pre className="pg-json">{last.body === null ? "No response" : pretty(last.body)}</pre>
            </div>
          ) : null}
        </div>
      </section>

      <section className="pg-pane pg-time" aria-labelledby="pg-time-h">
        <h2 className="d-two" id="pg-time-h">
          {gate ? "One approval, many answers." : "One policy, many answers."}{" "}
          <span>{gate ? "Ask again now, tomorrow or next month. The window never opens again, and Relay counts every answer." : "The agent keeps asking for as long as the policy stands, and Relay counts every answer."}</span>
        </h2>
        {calls.length ? (
          <>
            <p className="small muted">
              {calls.length === 1 ? "1 call" : `${calls.length} calls`} so far under {gate ? "one approval" : "one company policy"}: {answers.filter((c) => !c.run!.cached).length} fresh, {answers.filter((c) => c.run!.cached).length} saved, {calls.filter((c) => c.error && REFUSED[c.error.code]).length} refused{calls.some((c) => c.error && !REFUSED[c.error.code]) ? `, ${calls.filter((c) => c.error && !REFUSED[c.error.code]).length} failed` : ""}.
              {lastRun ? <> {percent(shareLeft(lastRun, contract))} of this month&apos;s limit is left.</> : null}
            </p>
            <ol className="pg-calls">
              {calls.map((c) => (
                <li key={c.n}>
                  <span className="measured pg-calls-n">{c.n}</span>
                  <span className="pg-calls-q">{c.label}</span>
                  {c.run ? (c.run.cached ? <span className="chip">Saved answer</span> : <span className="chip cool">Fresh answer</span>) : <span className="chip bad">{REFUSED[c.error!.code] ? "Refused" : "Failed"}</span>}
                  <span className="pg-calls-l">
                    <span className="measured muted">{clock(c.at)}</span>
                    {c.run ? <><Meter share={shareLeft(c.run, contract)} /><span className="measured">{c.run.budget.calls_left} of {contract.calls_per_30_days} left</span></> : <span className="small muted">Nothing given out</span>}
                  </span>
                </li>
              ))}
            </ol>
            <div>
              <button type="button" className="btn" onClick={run} disabled={blocked} aria-busy={busy || waiting}>
                {busy || waiting ? <span className="spin" aria-hidden="true" /> : <Icon name="refresh" className="s" />}{gate && !gate.grantId ? "Approve and run" : "Ask again"}
              </button>
            </div>
          </>
        ) : (
          <p className="pg-empty">No calls yet. Run the question, then ask again a few times: the same question returns the saved answer, a changed one uses a little of the limit.</p>
        )}
      </section>

      <Snippets operation={operation} input={input} />
    </>
  );
}

function Meter({ share }: { share: number }) {
  return <span className="pg-meter" role="img" aria-label={`${percent(share)} of the limit left`}><span style={{ transform: `scaleX(${share})` }} /></span>;
}

function ResetNote({ iso }: { iso: string }) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return <span className="small muted">Resets on {d.toLocaleDateString(undefined, { day: "numeric", month: "long" })}.</span>;
}

/** The answer in plain words. It uses only what came back, plus the labels the app itself registered. */
function Answer({ id, call, data }: { id: QId; call: Call; data: Data }) {
  const result = call.run!.result as Record<string, unknown>;
  switch (id) {
    case "slots": {
      const slots = Array.isArray(result.slots) ? (result.slots as { start: string; end: string }[]) : [];
      if (!slots.length) return <strong className="pg-big">No free time found</strong>;
      return (
        <>
          <strong className="pg-big">{slots.length === 1 ? "1 free time" : `${slots.length} free times`}</strong>
          <ul className="pg-lines">{slots.map((s) => <li key={s.start}>{dayOf(s.start)}, {timeOf(s.start)} to {timeOf(s.end)}</li>)}</ul>
        </>
      );
    }
    case "rank": {
      const ranking = Array.isArray(result.ranking) ? (result.ranking as string[]) : [];
      const name = (tid: string) => data.trips.find((t) => t.id === tid)?.label ?? tid;
      return (
        <>
          <strong className="pg-big">{ranking.length ? name(ranking[0]) : "No ranking"}</strong>
          {ranking.length > 1 ? <ol className="pg-lines" start={2}>{ranking.slice(1).map((tid) => <li key={tid}>{name(tid)}</li>)}</ol> : null}
          <p className="small muted">The order only. No scores and no reasons.</p>
        </>
      );
    }
    case "check": {
      const yes = result.answer === true;
      const reason = typeof result.reason === "string" ? result.reason : "";
      const check = JSON.parse(call.inputKey).check as string;
      const words = reason === "not_found" ? "There is no order with this id." : REASONS[check]?.[reason] ?? "";
      return (
        <>
          <strong className={yes ? "pg-big yes" : "pg-big no"}>{yes ? "Yes" : "No"}</strong>
          <p>{words} <span className="small muted">Reason code</span> <span className="measured">{reason}</span></p>
        </>
      );
    }
    case "totals": {
      const r = result as unknown as Range;
      return (
        <>
          <strong className="pg-big">{capital(rangeWords(r))}</strong>
          <p className="small muted">Euros a month, averaged over the last three months. The exact figure stays inside.</p>
        </>
      );
    }
    case "profile": {
      const facts = (result.facts && typeof result.facts === "object" ? result.facts : {}) as Record<string, string>;
      const shared = data.attributes.filter((a) => a.options.some((o) => o.id === facts[a.key]));
      return (
        <>
          <strong className="pg-big">{shared.length} of {data.attributes.length} facts shared</strong>
          <dl className="kv pg-kv">
            {data.attributes.map((a) => {
              const label = a.options.find((o) => o.id === facts[a.key])?.label;
              return (
                <div key={a.key} style={{ display: "contents" }}>
                  <dt>{a.label}</dt>
                  <dd>{label ?? <span className="muted">Not shared</span>}</dd>
                </div>
              );
            })}
          </dl>
        </>
      );
    }
  }
}

const indent = (text: string, by: string) => text.split("\n").map((l, i) => (i ? by + l : l)).join("\n");
type Lang = "curl" | "js" | "mcp";
const LANGS: [Lang, string][] = [["curl", "curl"], ["js", "JavaScript"], ["mcp", "AI agent (MCP)"]];

/** The same call as copy-paste code. Endpoint shapes are the ones in the developer docs; keys and ids are placeholders. */
function Snippets({ operation, input }: { operation: string; input: Record<string, unknown> }) {
  const [lang, setLang] = useState<Lang>("curl");
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const code: Record<Lang, string> = {
    curl: `curl -X POST https://YOUR-RELAY/api/v1/operations/${operation} \\
  -H "Authorization: Bearer rk_..." \\
  -H "content-type: application/json" \\
  -d '${indent(pretty({ grant_id: "gr_...", input }), "  ")}'`,
    js: `// Runs on your server. The API key never goes to a browser.
const res = await fetch("https://YOUR-RELAY/api/v1/operations/${operation}", {
  method: "POST",
  headers: { Authorization: "Bearer rk_...", "content-type": "application/json" },
  body: JSON.stringify(${indent(pretty({ grant_id: "gr_...", input }), "  ")}),
});
const answer = await res.json();
if (!res.ok) throw new Error(answer.error.code); // refused: nothing was released
console.log(answer.result, answer.receipt_id, answer.cached, answer.budget);`,
    mcp: `curl -X POST https://YOUR-RELAY/api/mcp \\
  -H "Authorization: Bearer rg_..." \\
  -H "content-type: application/json" \\
  -d '${indent(pretty({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: operation, arguments: input } }), "  ")}'`,
  };
  const notes: Record<Lang, string> = {
    curl: "From your server, with your app's secret key (rk_...) and the grant id you stored after the approval.",
    js: "The same call with fetch. The reply carries the answer, the receipt id, whether it was a saved answer, and the limit that is left.",
    mcp: "An AI agent holds a token (rg_...) tied to one approval and calls the question as a tool. The answer comes back in structuredContent, with the receipt and the limit in _meta.",
  };
  async function copy() {
    try {
      await navigator.clipboard.writeText(code[lang]);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }
  return (
    <section className="pg-pane pg-code" aria-labelledby="pg-code-h">
      <h2 className="d-two" id="pg-code-h">The same call in your code. <span>It follows the inputs above.</span></h2>
      <div className="pg-code-bar">
        <div className="pg-seg" role="group" aria-label="Code format">
          {LANGS.map(([key, text]) => <button type="button" key={key} aria-pressed={lang === key} onClick={() => { setLang(key); setCopied(null); }}>{text}</button>)}
        </div>
        <button type="button" className="btn small" onClick={copy}>
          <Icon name={copied === "yes" ? "check" : "copy"} className="s" />{copied === "yes" ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="pg-json" suppressHydrationWarning>{code[lang]}</pre>
      <p className="small muted" aria-live="polite">{copied === "failed" ? "Copying is blocked in this browser. Select the text and copy it by hand." : notes[lang]}</p>
      <p className="small"><a href="/docs">Read the developer docs</a></p>
    </section>
  );
}
