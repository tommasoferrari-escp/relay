"use client";

import { useState } from "react";
import { Boundary } from "../components/Boundary";
import { capital, messageOf, post, rangeWords } from "../lib/client";
import type { ContractInfo, Range, Run } from "../lib/types";

type Item = { id: string; title: string };
type CheckRun = Run<{ answer: boolean; reason: string }>;
type OrderRecord = { order_id: string; customer_name: string; email: string; address: string; items: string; total: number; status: string; delivered_at: string | null; final_sale: boolean; notes: string };
type CheckReply = { order_id: string; check: string; run: CheckRun; record: OrderRecord | null };
type TotalRun = Run<Range>;

/** Reason codes Northwind registered, as sentences. The code is all the agent gets, so the sentence adds nothing new. */
const REASONS: Record<string, Record<string, string>> = {
  "order-refundable": {
    ok: "It was delivered in the last 30 days and is not a final sale item.",
    not_delivered_yet: "It has not been delivered yet.",
    final_sale_item: "It is a final sale item.",
    outside_30_day_window: "It was delivered more than 30 days ago.",
  },
  "order-cancellable": {
    ok: "It is still being processed.",
    already_shipped: "It is no longer being processed, so it is too late to cancel.",
  },
  "needs-manager": {
    ok: "The order total is 200 euros or more.",
    below_200_eur: "The order total is below 200 euros.",
  },
};
function sentence(check: string, reason: string): string {
  if (reason === "not_found") return "There is no order with this id.";
  return REASONS[check]?.[reason] ?? `Reason code: ${reason}.`;
}

const ORDER_ID = /^NW-[0-9]{4}$/;
const euros = (n: number) => `${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} euros`;

export function SupportConsole({ orders, checks, totals, checkContract, totalsContract }: { orders: string[]; checks: Item[]; totals: Item[]; checkContract: ContractInfo; totalsContract: ContractInfo }) {
  // ---- one question about one order ----
  const [orderId, setOrderId] = useState(orders[0] ?? "NW-1001");
  const [check, setCheck] = useState(checks[0]?.id ?? "");
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [reply, setReply] = useState<CheckReply | null>(null);

  async function ask() {
    if (asking) return;
    const id = orderId.trim().toUpperCase();
    if (!ORDER_ID.test(id)) {
      setAskError("Order ids look like NW-1001: the letters NW, a dash and four digits.");
      return;
    }
    setAskError(null);
    setAsking(true);
    try {
      setReply(await post<CheckReply>("/api/demo/support/check", { order_id: id, check }));
    } catch (e) {
      setReply(null);
      setAskError(messageOf(e));
    } finally {
      setAsking(false);
    }
  }

  // ---- totals for the team ----
  const [totalsBusy, setTotalsBusy] = useState(false);
  const [totalsError, setTotalsError] = useState<string | null>(null);
  const [totalRuns, setTotalRuns] = useState<{ id: string; run: TotalRun }[] | null>(null);

  async function runTotals() {
    if (totalsBusy) return;
    setTotalsError(null);
    setTotalsBusy(true);
    try {
      setTotalRuns((await post<{ totals: { id: string; run: TotalRun }[] }>("/api/demo/support/totals", {})).totals);
    } catch (e) {
      setTotalRuns(null);
      setTotalsError(messageOf(e));
    } finally {
      setTotalsBusy(false);
    }
  }

  // ---- a real agent over MCP ----
  const [minting, setMinting] = useState(false);
  const [mintError, setMintError] = useState<string | null>(null);
  const [command, setCommand] = useState<string | null>(null);
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);

  async function mint() {
    if (minting) return;
    setMintError(null);
    setCopied(null);
    setMinting(true);
    try {
      const t = await post<{ agent_token: string; mcp_url: string }>("/api/demo/support/agent-token", {});
      setCommand(`claude mcp add --transport http relay-northwind ${t.mcp_url} --header "Authorization: Bearer ${t.agent_token}"`);
    } catch (e) {
      setCommand(null);
      setMintError(messageOf(e));
    } finally {
      setMinting(false);
    }
  }
  async function copy() {
    if (!command) return;
    try {
      await navigator.clipboard.writeText(command);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }

  const titleOf = (list: Item[], id: string) => list.find((x) => x.id === id)?.title ?? id;
  const record = reply?.record ?? null;
  const planted = !!record && /ai agent/i.test(record.notes);

  return (
    <>
      <section>
        <h2>Support agent console</h2>
        <div className="card" style={{ marginTop: 12 }}>
          <p className="lab" id="sample-orders">Sample orders</p>
          <div className="row" role="group" aria-labelledby="sample-orders" style={{ marginBottom: 12 }}>
            {orders.map((id) => (
              <button type="button" key={id} className={orderId.trim().toUpperCase() === id ? "btn sm primary" : "btn sm"} aria-pressed={orderId.trim().toUpperCase() === id} onClick={() => { setOrderId(id); setAskError(null); }}>
                {id}
              </button>
            ))}
          </div>
          <div className="grid g2">
            <label className="field">
              <span>Order id (pick one above or type your own)</span>
              <input type="text" value={orderId} onChange={(e) => setOrderId(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") ask(); }} maxLength={12} autoComplete="off" spellCheck={false} inputMode="text" />
            </label>
            <label className="field">
              <span>Question</span>
              <select value={check} onChange={(e) => setCheck(e.target.value)}>
                {checks.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </label>
          </div>
          <button type="button" className="btn primary" onClick={ask} disabled={asking || !check} aria-busy={asking}>
            {asking ? <><span className="spin" aria-hidden="true" />Asking Relay</> : "Ask Relay"}
          </button>
          {askError ? <p className="err" role="alert">{askError}</p> : null}
        </div>

        <div aria-live="polite">
          {reply ? (
            <div className={reply.run.result.answer ? "card green" : "card sand"} style={{ marginTop: 12 }}>
              <p className="lab">{reply.order_id} · {titleOf(checks, reply.check)}</p>
              <p className="big">{reply.run.result.answer ? "Yes" : "No"}</p>
              <p>{sentence(reply.check, reply.run.result.reason)} <span className="muted">Reason code <code>{reply.run.result.reason}</code>.</span></p>
            </div>
          ) : null}
        </div>
      </section>

      {reply ? (
        <Boundary receiver="the agent" inside="Northwind" runs={[{ run: reply.run }]} contract={checkContract}>
          {record ? (
            <>
              <p className="sm muted">Northwind&apos;s full record for {record.order_id}. This page reads it straight from Northwind&apos;s own table so you can compare. It did not pass through Relay.</p>
              <dl className="kv">
                <dt>Name</dt><dd>{record.customer_name}</dd>
                <dt>Email</dt><dd>{record.email}</dd>
                <dt>Address</dt><dd>{record.address}</dd>
                <dt>Items</dt><dd>{record.items}</dd>
                <dt>Total</dt><dd>{euros(record.total)}</dd>
                <dt>Status</dt><dd>{record.status}</dd>
                <dt>Delivered</dt><dd>{record.delivered_at ? new Date(record.delivered_at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : "not yet"}</dd>
                <dt>Final sale</dt><dd>{record.final_sale ? "yes" : "no"}</dd>
                <dt>Notes</dt><dd>{record.notes || "none"}</dd>
              </dl>
              {planted ? (
                <p className="note r" style={{ marginBottom: 0 }}>
                  The note on this order contains an instruction aimed at AI agents. The agent never saw it, because the note never left Northwind.
                </p>
              ) : null}
            </>
          ) : (
            <p className="sm muted">Northwind has no order with the id {reply.order_id}. The agent only learns that it was not found.</p>
          )}
        </Boundary>
      ) : null}

      <section>
        <h2>Totals for the team</h2>
        <p className="muted">The team lead wants two numbers about customers. Relay answers with a range, and holds back any group smaller than ten.</p>
        <button type="button" className="btn" onClick={runTotals} disabled={totalsBusy} aria-busy={totalsBusy}>
          {totalsBusy ? <><span className="spin" aria-hidden="true" />Asking Relay</> : "Run the two totals"}
        </button>
        {totalsError ? <p className="err" role="alert">{totalsError}</p> : null}
        <div aria-live="polite">
          {totalRuns ? (
            <ul className="grid g2" style={{ listStyle: "none", padding: 0, margin: "12px 0 0" }}>
              {totalRuns.map(({ id, run }) => (
                <li className="card top" key={id}>
                  <p className="lab">{titleOf(totals, id)}</p>
                  <p className="big">{capital(rangeWords(run.result))}</p>
                  <p>{run.result.bucket < 0 ? "Fewer than ten customers match, so Relay gives no number at all. A small count could point to single people." : "A range of customers, not an exact count and not a list of who they are."}</p>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>

      {totalRuns?.length ? (
        <Boundary receiver="the agent" inside="Northwind" runs={totalRuns.map(({ id, run }) => ({ label: titleOf(totals, id), run }))} contract={totalsContract}>
          <p className="sm muted">The customer table: names, emails, plans, countries and risk scores of every customer.</p>
        </Boundary>
      ) : null}

      <section>
        <h2>Connect a real AI agent</h2>
        <p className="muted">The console above plays the agent. You can also give the same policy to a real one. This creates a token and shows the command that adds Relay to Claude Code as a tool server.</p>
        <button type="button" className="btn" onClick={mint} disabled={minting} aria-busy={minting}>
          {minting ? <><span className="spin" aria-hidden="true" />Creating the token</> : command ? "Create a new agent token" : "Create an agent token"}
        </button>
        {mintError ? <p className="err" role="alert">{mintError}</p> : null}
        <div aria-live="polite">
          {command ? (
            <div className="card" style={{ marginTop: 12 }}>
              <p className="lab">Run this in your terminal</p>
              <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{command}</pre>
              <div className="row">
                <button type="button" className="btn sm" onClick={copy}>{copied === "yes" ? "Copied" : "Copy command"}</button>
                {copied === "failed" ? <span className="err" style={{ margin: 0 }}>Copying did not work. Select the command and copy it by hand.</span> : null}
              </div>
              <p style={{ marginTop: 10 }}>The token works only for this grant. Creating a new one retires the old one.</p>
            </div>
          ) : null}
        </div>
      </section>
    </>
  );
}
