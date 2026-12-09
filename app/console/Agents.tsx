import Link from "next/link";
import { type Agent, type Budget, MAX_AGENTS } from "@/lib/agents";
import type { Grant } from "@/lib/apps";
import { Icon } from "../components/Icon";
import { Logo } from "@/app/components/Logo";
import { addAgentAction, agentTokenAction, mintAgentTokenAction, removeAgentAction, revokeGrantAction, saveAgentQuestionsAction } from "./actions";
import { ActionForm } from "./Forms";

export type Question = { id: string; title: string };
const day = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "Europe/Berlin" });

/** The registered questions as tick boxes. Nothing is ticked for a new agent: it may ask only what is chosen for it. */
function Choices({ checks, totals, lookups, picked, questionsHref }: { checks: Question[]; totals: Question[]; lookups: Question[]; picked?: Agent; questionsHref: string }) {
  if (checks.length + totals.length + lookups.length === 0) return <p className="notice"><Icon name="info" /><span>No questions yet. <Link href={questionsHref}>Register questions</Link> first.</span></p>;
  return (
    <fieldset className="c-fieldset">
      <legend>Questions it may ask</legend>
      <div className="c-picks">
        {checks.map((c) => <label key={`c${c.id}`} className="choice"><input type="checkbox" name="checks" value={c.id} defaultChecked={picked?.checks.includes(c.id)} /><span>{c.title}<span className="small muted"> Yes or no</span></span></label>)}
        {totals.map((t) => <label key={`t${t.id}`} className="choice"><input type="checkbox" name="aggregates" value={t.id} defaultChecked={picked?.aggregates.includes(t.id)} /><span>{t.title}<span className="small muted"> A range</span></span></label>)}
        {lookups.map((l) => <label key={`l${l.id}`} className="choice"><input type="checkbox" name="lookups" value={l.id} defaultChecked={picked?.lookups.includes(l.id)} /><span>{l.title}<span className="small muted"> Listed fields</span></span></label>)}
      </div>
    </fieldset>
  );
}

/** A company's agents: who may ask what, each one's own address, token and what is left of its monthly limit. */
export function Agents({ appId, agents, budgets, legacy, checks, totals, lookups, questionsHref }: { appId: string; agents: Agent[]; budgets: Record<string, Record<string, Budget>>; legacy: Grant[]; checks: Question[]; totals: Question[]; lookups: Question[]; questionsHref: string }) {
  const hidden = { app_id: appId };
  const now = Date.now();
  const active = agents.filter((a) => a.status === "active");
  const removed = agents.filter((a) => a.status === "removed" && (a.ended_at ?? 0) > now - 30 * 86_400_000);
  const all = checks.length + totals.length + lookups.length;
  return (
    <section className="stack l" aria-labelledby="access">
      <div className="c-head">
        <h2 id="access">Your AI tools</h2>
        <p className="muted">Each AI tool asks only what you tick, at its own address.</p>
      </div>
      <div className="c-works">
        <span className="small muted">Any AI tool that speaks MCP can connect, for example</span>
        <ul>
          <li><Logo name="claude" label /></li><li><Logo name="openai" label /></li><li><Logo name="grok" label /></li><li><Logo name="googlegemini" label /></li><li><Logo name="cursor" label /></li>
        </ul>
      </div>

      {active.length === 0 ? (
        <p className="notice"><Icon name="info" /><span>No AI tools yet. Add the first one below.</span></p>
      ) : (
        <ul className="ruled c-agents">
          {active.map((a) => {
            const b = budgets[a.id] ?? {};
            const left = [a.checks.length && b.check ? `${b.check.calls_left} checks` : "", a.aggregates.length && b.aggregate ? `${b.aggregate.calls_left} totals` : "", a.lookups.length && b.lookup ? `${b.lookup.calls_left} lookups` : ""].filter(Boolean).join(", ");
            return (
              <li key={a.id}>
                <div className="c-agent-head">
                  <div className="row"><h3>{a.name}</h3><span className="chip ok">active</span>{a.has_token ? null : <span className="chip">no token yet</span>}</div>
                  <div className="row top">
                    <ActionForm action={agentTokenAction} submit={a.has_token ? "New token" : "Get token"} hidden={{ ...hidden, agent_id: a.id }} result="setup" small inline />
                    <form action={removeAgentAction}><input type="hidden" name="app_id" value={appId} /><input type="hidden" name="agent_id" value={a.id} /><button className="btn small danger">Remove</button></form>
                  </div>
                </div>
                <dl className="kv">
                  <dt>Address</dt><dd><code className="instrument">{a.address}</code></dd>
                  <dt>May ask</dt><dd><span className="measured">{a.checks.length + a.aggregates.length + a.lookups.length}</span> of <span className="measured">{all}</span> questions</dd>
                  <dt>Left this period</dt><dd><span className="measured instrument">{left || "nothing"}</span>{b.check ? <span className="small muted"> until {day(Date.parse(b.check.resets_at))}</span> : null}</dd>
                  <dt>Valid until</dt><dd>{a.grant ? day(a.grant.expires_at) : ""}</dd>
                </dl>
                {a.stale.length > 0 && <p className="notice bad"><Icon name="alert" /><span>Changed since: <span className="measured">{a.stale.join(", ")}</span>. Refused until you save its questions again.</span></p>}
                <details className="fold">
                  <summary>Change its questions</summary>
                  <ActionForm action={saveAgentQuestionsAction} submit="Save questions" hidden={{ ...hidden, agent_id: a.id }} okText="Saved. Same address, token and limit." small wide>
                    <Choices checks={checks} totals={totals} lookups={lookups} picked={a} questionsHref={questionsHref} />
                  </ActionForm>
                </details>
              </li>
            );
          })}
        </ul>
      )}

      <div className="panel stack">
        <h3>Add an AI tool</h3>
        <p className="small muted">Up to <span className="measured">{MAX_AGENTS}</span> agents. The same name is the same agent, with its used limit.</p>
        <ActionForm action={addAgentAction} submit="Add AI tool" hidden={hidden} result="setup" wide>
          <label className="field c-narrow"><span>Name</span><input type="text" name="name" maxLength={60} placeholder="Support agent" required /></label>
          <Choices checks={checks} totals={totals} lookups={lookups} questionsHref={questionsHref} />
          <label className="field c-narrow"><span>Valid for (days)</span><input type="number" name="days" defaultValue={90} min={1} max={365} /></label>
        </ActionForm>
      </div>

      {removed.length > 0 && (
        <details className="fold">
          <summary>Removed AI tools ({removed.length})</summary>
          <ul className="ruled">
            {removed.map((a) => <li key={a.id}><div className="row between"><span>{a.name}</span><span className="small muted">Removed {day(a.ended_at ?? now)}. Counts until {day((a.ended_at ?? now) + 30 * 86_400_000)}.</span></div></li>)}
          </ul>
          <p className="small muted">Add one again under the same name. It keeps its used limit.</p>
        </details>
      )}

      {legacy.length > 0 && (
        <details className="fold">
          <summary>Permissions without an AI tool ({legacy.length})</summary>
          <p className="small muted">Made before agents existed. Each covers every question it pinned, with its own limit.</p>
          <div className="table-wrap"><table><thead><tr><th>Name</th><th>Status</th><th>Ends</th><th><span className="visually-hidden">Actions</span></th></tr></thead><tbody>
            {legacy.map((g) => {
              const status = g.revoked_at ? "ended" : g.expires_at <= now ? "expired" : "active";
              return (<tr key={g.id}><td>{g.label}<br /><code className="instrument">{g.id}</code></td><td><span className={status === "active" ? "chip ok" : status === "ended" ? "chip bad" : "chip"}>{status}</span></td><td className="small muted nowrap">{day(g.expires_at)}</td>
                <td className="actions-cell">{status === "active" && <div className="row top"><ActionForm action={mintAgentTokenAction} submit="Get agent token" hidden={{ ...hidden, grant_id: g.id }} result="agent" small inline /><form action={revokeGrantAction}><input type="hidden" name="app_id" value={appId} /><input type="hidden" name="grant_id" value={g.id} /><button className="btn small danger">End access</button></form></div>}</td></tr>);
            })}
          </tbody></table></div>
        </details>
      )}
    </section>
  );
}
