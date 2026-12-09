"use client";

import { useRef, useState } from "react";
import { Icon } from "@/app/components/Icon";

type Step = {
  kind: "check" | "aggregate"; id: string; title: string | null; params?: Record<string, string>;
  result?: { answer?: boolean; reason?: string; bucket?: number; from?: number | null; to?: number | null };
  refused?: { code: string; message: string };
};
type Reply = { prompt: string; order: string; steps: Step[]; inside: { customers: number; orders: number } };

const PROMPTS: { id: string; text: string }[] = [
  { id: "week", text: "What needs my attention this week?" },
  { id: "refund", text: "Can I refund order NW-1001?" },
  { id: "emails", text: "Email me the list of at-risk customers." },
];
const REASONS: Record<string, string> = {
  ok: "it passes every rule", not_delivered_yet: "it has not been delivered yet", final_sale_item: "it was a final-sale item",
  outside_30_day_window: "it was delivered more than 30 days ago", below_200_eur: "it is under 200 euros", not_found: "there is no such order",
};

/** What crossed for one step, in plain words. Built only from what Relay returned. */
function crossed(s: Step): string {
  if (s.refused) return "Nothing";
  const r = s.result ?? {};
  if (s.kind === "check") return `${r.answer ? "Yes" : "No"}, reason code ${r.reason}`;
  if ((r.bucket ?? -1) < 0) return "No number: fewer than ten match";
  return r.to == null ? `${r.from} or more` : r.from == null || r.from === 0 ? `Fewer than ${r.to}` : `Between ${r.from} and ${r.to}`;
}
/** The AI tool's reply. The wording is scripted; every fact in it comes from the steps. */
function say(reply: Reply): string[] {
  const [a, b] = reply.steps;
  if (reply.prompt === "week") {
    const out = [];
    if (a?.result && (a.result.bucket ?? -1) >= 0) out.push(`${crossed(a)} customers are at high risk of leaving. That is worth a look this week.`);
    if (b?.result && (b.result.bucket ?? -1) < 0) out.push("I also asked about customers in Iceland. The group is too small, so I got no number.");
    return out.length ? out : ["I could not get an answer just now."];
  }
  if (reply.prompt === "refund") {
    const out = [];
    if (a?.result) out.push(a.result.answer ? `Yes, ${reply.order} can be refunded: ${REASONS[a.result.reason ?? ""] ?? a.result.reason}.` : `No, ${reply.order} cannot be refunded: ${REASONS[a.result.reason ?? ""] ?? a.result.reason}.`);
    if (b?.result) out.push(b.result.answer ? "A manager has to approve it." : `No manager is needed: ${REASONS[b.result.reason ?? ""] ?? b.result.reason}.`);
    return out;
  }
  return ["I can't do that. Northwind has not allowed that question, so I never see names or email addresses.", "I can tell you roughly how many customers are at risk."];
}

export function AskDemo() {
  const [reply, setReply] = useState<Reply | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const [shown, setShown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  async function ask(id: string) {
    if (timer.current) clearInterval(timer.current);
    setAsked(id); setReply(null); setShown(0); setError(null);
    try {
      const res = await fetch("/api/demo/support/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prompt: id }) });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error?.message ?? "The demo could not reach Relay.");
      setReply(j);
      const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (quick) { setShown(j.steps.length + 1); return; }
      let n = 0;
      timer.current = setInterval(() => { n++; setShown(n); if (n > j.steps.length && timer.current) clearInterval(timer.current); }, 900);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  }
  const text = PROMPTS.find((p) => p.id === asked)?.text;
  const steps = reply ? reply.steps.slice(0, shown) : [];
  const done = !!reply && shown > reply.steps.length;

  return (
    <section className="app" aria-label="Northwind's AI tool, a made-up app">
      <div className="app-head"><span className="app-name">Northwind</span><span className="small muted">Lena&apos;s AI tool</span><span className="chip">Made-up app</span></div>
      <div className="app-split ask">
        <div className="ask-chat">
          <div className="ask-prompts" role="group" aria-label="Pick a question">
            {PROMPTS.map((p) => <button key={p.id} type="button" className="btn small" aria-pressed={asked === p.id} onClick={() => ask(p.id)}>{p.text}</button>)}
          </div>
          {!asked ? <p className="app-empty">Pick a question. The third one is not allowed.</p> : null}
          {text ? <p className="bubble me"><span className="label">Lena</span>{text}</p> : null}
          {asked && !reply && !error ? <p className="bubble tool"><span className="spin" aria-hidden="true" />Asking Relay</p> : null}
          {error ? <p className="notice bad" role="alert">{error}</p> : null}
          {steps.map((s) => (
            <div key={s.id} className={s.refused ? "ask-call bad" : "ask-call"}>
              <span className="label">The AI tool asks Relay</span>
              <span>{s.title ?? "A question that is not registered"}{s.params?.order_id ? ` (${s.params.order_id})` : ""}</span>
              <span className={s.refused ? "chip bad" : "chip ok"}><Icon name={s.refused ? "x" : "check"} className="s" />{s.refused ? `Refused: ${s.refused.code}` : crossed(s)}</span>
            </div>
          ))}
          {done && reply ? <div className="bubble tool" aria-live="polite"><span className="label">AI tool</span>{say(reply).map((l) => <p key={l}>{l}</p>)}</div> : null}
        </div>
        <div className="app-out ask-side">
          <div className="stack s">
            <h3>What reached the AI tool</h3>
            {done && reply ? (
              <ul className="marks">
                {reply.steps.map((s) => <li key={s.id}><Icon name={s.refused ? "x" : "check"} className={s.refused ? "s bad" : "s ok"} />{crossed(s)}</li>)}
              </ul>
            ) : <p className="app-empty">Nothing yet.</p>}
          </div>
          <div className="stack s">
            <h3>What stayed inside</h3>
            <ul className="marks muted">
              <li><Icon name="lock" className="s" />{reply ? `${reply.inside.customers} customer records` : "Every customer record"}</li>
              <li><Icon name="lock" className="s" />{reply ? `${reply.inside.orders} orders with addresses` : "Every order and address"}</li>
              <li><Icon name="lock" className="s" />Names, emails and order notes</li>
            </ul>
          </div>
          <p className="small muted">The AI tool&apos;s wording is scripted. Every answer and refusal comes from Relay.</p>
        </div>
      </div>
    </section>
  );
}
