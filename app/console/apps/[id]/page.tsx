import { listConnections, listGrants, ownerOfApp } from "@/lib/apps";
import { listAppEvents, usageSummary } from "@/lib/audit";
import { defHash } from "@/lib/config";
import { CONTRACTS } from "@/lib/contracts";
import { appUrl } from "@/lib/env";
import { requireApp } from "@/lib/session";
import { addConnectorAction, createPolicyGrantAction, deleteConnectorAction, mintAgentTokenAction, revokeGrantAction, rotateKeyAction, runAction, saveConfigAction, saveOriginsAction, testLinkAction, verifyLogAction } from "../../actions";
import { Icon } from "../../../components/Icon";
import { ActionForm, ConfigEditor } from "../../Forms";

const EVENT_TONE: Record<string, string> = { "operation.released": "ok", "grant.approved": "ok", "operation.refused": "bad", "operation.blocked": "bad", "grant.declined": "bad", "grant.revoked": "bad" };
const when = (ms: number) => new Date(ms).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });

const PERSONAL_EXAMPLE = {
  candidate_sets: { "autumn-courses": { title: "Autumn courses", items: [{ id: "pottery", label: "Pottery for beginners", description: "Hands-on evening class, small group" }, { id: "spanish-a2", label: "Spanish A2", description: "Twice a week, conversation focus" }, { id: "trail-running", label: "Trail running club", description: "Sunday morning runs in the forest" }] } },
  aggregates: { groceries: { title: "Groceries per month", kind: "personal", direction: "spend", category: "groceries", months: 3, metric: "monthly_average", buckets: [150, 250, 350, 500] } },
  profiles: { basics: { title: "Your basics", attributes: [{ key: "diet", label: "Diet", options: [{ id: "none", label: "No restrictions" }, { id: "vegetarian", label: "Vegetarian" }, { id: "vegan", label: "Vegan" }] }] } },
};
const COMPANY_EXAMPLE = {
  checks: { "order-refundable": { title: "Is this order refundable?", connector: "sample", query: "select status, delivered_at, final_sale from demo_orders where order_id = $1", params: { order_id: { pattern: "NW-[0-9]{4}" } }, conditions: [{ field: "status", op: "eq", value: "delivered", fail: "not_delivered_yet" }, { field: "final_sale", op: "is_false", fail: "final_sale_item" }, { field: "delivered_at", op: "within_days", value: 30, fail: "outside_30_day_window" }] } },
  aggregates: { "at-risk-customers": { title: "Customers at high churn risk", kind: "company", connector: "sample", query: "select count(*)::int as n from demo_customers where churn_risk = 'high'", buckets: [25, 50, 100], min_group: 10 } },
};
const DEFAULT_INPUT: Record<string, object> = {
  find_slots: { date_from: new Date().toISOString().slice(0, 10), window_days: 7, slot_minutes: 60 },
  rank_options: { candidate_set: "autumn-courses", top_k: 3 },
  aggregate: { aggregate: "groceries" },
  profile: { profile: "basics" },
  check: { check: "order-refundable", params: { order_id: "NW-1001" } },
};

export default async function AppPage({ params }: { params: Promise<{ id: string }> }) {
  const { app } = await requireApp((await params).id);
  const [grants, connectors, events, usage] = await Promise.all([listGrants(app.id), listConnections(ownerOfApp(app.id)), listAppEvents(app.id, 60), usageSummary(app.id)]);
  const now = Date.now();
  const active = grants.filter((g) => !g.revoked_at && g.expires_at > now);
  const ops = Object.values(CONTRACTS).filter((c) => c.modes.includes(app.mode));
  const base = appUrl();
  const defs = Object.entries(app.config).flatMap(([section, entries]) => Object.entries(entries ?? {}).map(([id, def]) => ({ section, id, title: (def as { title: string }).title, hash: defHash(def) })));
  const hidden = { app_id: app.id };

  return (
    <>
      <header className="page-head">
        <div className="row">
          <h1>{app.name}</h1>
          <span className="chip">{app.mode} mode</span>
        </div>
        <dl className="kv">
          <dt>App id</dt><dd><code className="instrument">{app.id}</code></dd>
          <dt>API key</dt><dd><code>{app.key_prefix}…</code> (shown in full only when created or rotated)</dd>
          <dt>Relay address</dt><dd><code>{base}</code></dd>
        </dl>
      </header>

      <section className="section tight" aria-labelledby="register">
        <div className="section-head split">
          <h2 id="register">Register what this app may ask</h2>
          <p className="muted">{app.mode === "personal" ? "Candidate lists, totals and profile forms are registered here. People approve these exact definitions. If you change one, existing approvals for it stop working until the person approves again." : "Checks and totals are registered here. A policy grant pins these exact definitions. If you change one, create a new policy grant."}</p>
        </div>
        <div className="stack">
          <div className="table-wrap"><table><thead><tr><th>Kind</th><th>Id</th><th>Title</th><th>Fingerprint</th></tr></thead><tbody>
            {defs.map((d) => <tr key={d.section + d.id}><td>{d.section.replace(/_/g, " ")}</td><td><code>{d.id}</code></td><td>{d.title}</td><td><code className="instrument">{d.hash}</code></td></tr>)}
            {defs.length === 0 && <tr><td colSpan={4} className="muted">Nothing registered yet. Load the example and save it to start.</td></tr>}
          </tbody></table></div>
          <p className="small muted">Operations available in {app.mode} mode: {ops.map((o, i) => <span key={o.operation}>{i > 0 ? ", " : ""}<span className="measured">{o.operation}</span></span>)}. The full rules for each are in the <a href="/contracts">contract catalogue</a>; the shapes are in the <a href="/docs">docs</a>.</p>
          <details className="fold" open>
            <summary>Configuration</summary>
            <ConfigEditor action={saveConfigAction} appId={app.id} initial={JSON.stringify(app.config, null, 2)} examples={{ [app.mode]: JSON.stringify(app.mode === "personal" ? PERSONAL_EXAMPLE : COMPANY_EXAMPLE, null, 2) }} />
          </details>
        </div>
      </section>

      {app.mode === "company" && (
        <section className="section tight" aria-labelledby="connect">
          <div className="section-head split">
            <h2 id="connect">Connect your data</h2>
            <p className="muted">Relay reads one record per check, with your query and the agent&apos;s values passed as parameters. Use a read-only database user. The built-in connector <code>sample</code> points at demo tables so you can try checks first.</p>
          </div>
          <div className="stack l">
            <div className="table-wrap"><table><thead><tr><th>Connector</th><th>Type</th><th>Id to use in definitions</th><th><span className="visually-hidden">Actions</span></th></tr></thead><tbody>
              <tr><td>Sample tables</td><td className="muted">built in</td><td><code>sample</code></td><td></td></tr>
              {connectors.map((c) => <tr key={c.id}><td>{c.label}</td><td className="muted">{String(c.meta.type)}</td><td><code className="instrument">{c.id}</code></td><td className="actions-cell"><form action={deleteConnectorAction}><input type="hidden" name="app_id" value={app.id} /><input type="hidden" name="connector_id" value={c.id} /><button className="btn small danger"><Icon name="trash" className="s" />Remove</button></form></td></tr>)}
            </tbody></table></div>
            <div className="panels c2">
              <div className="stack"><h3>Add a Postgres database</h3>
                <ActionForm action={addConnectorAction} submit="Add database" tone="plain" hidden={{ ...hidden, type: "postgres" }} result="connector">
                  <label className="field"><span>Label</span><input type="text" name="label" placeholder="Orders database" /></label>
                  <label className="field"><span>Connection string (stored encrypted)</span><input type="password" name="url" placeholder="postgres://readonly_user:…@db.example.com:5432/shop" autoComplete="off" required /></label>
                </ActionForm>
              </div>
              <div className="stack"><h3>Add a REST API</h3>
                <ActionForm action={addConnectorAction} submit="Add API" tone="plain" hidden={{ ...hidden, type: "rest" }} result="connector">
                  <label className="field"><span>Label</span><input type="text" name="label" placeholder="Orders API" /></label>
                  <label className="field"><span>Base address</span><input type="url" name="base_url" placeholder="https://api.example.com/v1" required /></label>
                  <label className="field"><span>Auth header name (optional)</span><input type="text" name="header_name" placeholder="Authorization" /></label>
                  <label className="field"><span>Auth header value (stored encrypted)</span><input type="password" name="header_value" autoComplete="off" /></label>
                </ActionForm>
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="section tight" aria-labelledby="grants">
        <div className="section-head"><h2 id="grants">Grants</h2></div>
        <div className="stack l">
          <div className="table-wrap"><table><thead><tr><th>Grant</th><th>Who</th><th>Operations</th><th>Status</th><th>Ends</th><th><span className="visually-hidden">Actions</span></th></tr></thead><tbody>
            {grants.map((g) => {
              const status = g.revoked_at ? "revoked" : g.expires_at <= now ? "expired" : "active";
              return (<tr key={g.id}><td><code className="instrument">{g.id}</code></td><td>{g.kind === "policy" ? `Policy: ${g.label}` : "A person"}</td><td className="measured">{g.operations.join(", ")}</td><td><span className={status === "active" ? "chip ok" : status === "revoked" ? "chip bad" : "chip"}>{status}</span></td><td className="small muted nowrap">{when(g.expires_at)}</td>
                <td className="actions-cell">{status === "active" && <div className="row top"><ActionForm action={mintAgentTokenAction} submit="Agent token" hidden={{ ...hidden, grant_id: g.id }} result="agent" small inline /><form action={revokeGrantAction}><input type="hidden" name="app_id" value={app.id} /><input type="hidden" name="grant_id" value={g.id} /><button className="btn small danger">Revoke</button></form></div>}</td></tr>);
            })}
            {grants.length === 0 && <tr><td colSpan={6} className="muted">No grants yet.</td></tr>}
          </tbody></table></div>
          {app.mode === "personal" ? (
            <div className="panels c2">
              <div className="stack"><h3>From your product</h3><p>Your server creates a link token, your page opens the consent window with the SDK, and the person approves. Full steps are in the <a href="/docs">docs</a>.</p>
                <pre>{`curl -X POST ${base}/api/v1/link-tokens \\
  -H "Authorization: Bearer ${app.key_prefix}…" \\
  -H "content-type: application/json" \\
  -d '{"subject":"your-user-id","operations":["find_slots"],
       "origin":"${app.origins[0] ?? "https://your-site.example"}"}'`}</pre>
                <ActionForm action={saveOriginsAction} submit="Save origins" hidden={hidden} small>
                  <label className="field"><span>Web addresses allowed to open the consent window</span><input type="text" name="origins" defaultValue={app.origins.join(" ")} placeholder="https://app.example.com" /></label>
                </ActionForm>
              </div>
              <div className="stack"><h3>Try the consent screen now</h3><p>Creates a one-time link for a test person and opens the same screen your users will see.</p>
                <ActionForm action={testLinkAction} submit="Create test link" tone="plain" hidden={hidden} result="link">
                  <div className="choices" role="group" aria-label="Operations">{ops.map((o) => <label key={o.operation} className="choice"><input type="checkbox" name="operations" value={o.operation} defaultChecked={o.operation === "find_slots"} /><span>{o.title}</span></label>)}</div>
                  <label className="field"><span>Test person id</span><input type="text" name="subject" defaultValue="console-test-user" /></label>
                </ActionForm>
              </div>
            </div>
          ) : (
            <div className="panel stack"><h3>Create a policy grant</h3><p>In company mode you decide what an agent may run. The grant covers every check and total registered right now.</p>
              <ActionForm action={createPolicyGrantAction} submit="Create policy grant" tone="plain" hidden={hidden} result="grant">
                <label className="field"><span>Label</span><input type="text" name="label" placeholder="Support agent" required /></label>
                <div className="choices" role="group" aria-label="Operations">{ops.map((o) => <label key={o.operation} className="choice"><input type="checkbox" name="operations" value={o.operation} defaultChecked /><span>{o.title}</span></label>)}</div>
                <label className="field"><span>Valid for (days)</span><input type="number" name="days" defaultValue={90} min={1} max={365} /></label>
              </ActionForm>
            </div>
          )}
        </div>
      </section>

      <section className="section tight" aria-labelledby="bench">
        <div className="section-head split">
          <h2 id="bench">Test bench</h2>
          <p className="muted">Run an operation under an active grant and see exactly what an app would receive.</p>
        </div>
        {active.length === 0 ? <p className="notice"><Icon name="info" /><span>Create a grant first.</span></p> : (
          <div className="panel">
            <ActionForm action={runAction} submit="Run operation" tone="plain" hidden={hidden} result="run" wide>
              <div className="cols c2">
                <label className="field"><span>Grant</span><select name="grant_id">{active.map((g) => <option key={g.id} value={g.id}>{g.id}, {g.kind === "policy" ? g.label : "person"}: {g.operations.join(", ")}</option>)}</select></label>
                <label className="field"><span>Operation</span><select name="operation">{ops.map((o) => <option key={o.operation} value={o.operation}>{o.operation}</option>)}</select></label>
              </div>
              <label className="field"><span>Input (JSON)</span><textarea name="input" className="short" rows={5} defaultValue={JSON.stringify(DEFAULT_INPUT[ops[0].operation], null, 2)} spellCheck={false} /><small className="examples">Examples: {ops.map((o) => <code key={o.operation}>{JSON.stringify(DEFAULT_INPUT[o.operation])}</code>)}</small></label>
            </ActionForm>
          </div>
        )}
      </section>

      <section className="section tight" aria-labelledby="activity">
        <div className="section-head split">
          <h2 id="activity">Activity</h2>
          <p className="muted">Every request is recorded, including refused ones. Entries are sealed in a chain, so a later edit shows.</p>
        </div>
        <div className="stack l">
          <div className="table-wrap"><table><thead><tr><th>Last 30 days</th><th>Results released</th><th>Requests refused</th><th>Bits disclosed</th></tr></thead><tbody>
            {usage.map((u) => <tr key={u.operation}><td className="measured">{u.operation}</td><td className="measured instrument">{u.released}</td><td className="measured instrument">{u.refused}</td><td className="measured instrument">{u.bits.toFixed(1)}</td></tr>)}
            {usage.length === 0 && <tr><td colSpan={4} className="muted">No calls in the last 30 days.</td></tr>}
          </tbody></table></div>
          <div className="table-wrap"><table><thead><tr><th>When</th><th>Event</th><th>Operation</th><th>Grant</th><th>Detail</th></tr></thead><tbody>
            {events.map((e) => <tr key={e.id}><td className="small muted nowrap">{when(e.ts)}</td><td><span className={EVENT_TONE[e.type] ? `chip ${EVENT_TONE[e.type]}` : "chip"}>{e.type}</span></td><td className="measured">{e.operation ?? ""}</td><td>{e.grant_id ? <code className="instrument">{e.grant_id}</code> : ""}</td><td className="small muted">{e.type === "operation.released" ? <>{e.detail.bits} bits, {e.detail.channel}, receipt <span className="measured instrument">{e.id}</span></> : e.detail.code ? <><span className="measured">{e.detail.code}</span>{e.detail.channel ? `, ${e.detail.channel}` : ""}</> : e.detail.reason ?? ""}</td></tr>)}
            {events.length === 0 && <tr><td colSpan={5} className="muted">No activity yet.</td></tr>}
          </tbody></table></div>
          <ActionForm action={verifyLogAction} submit="Check this app's own log" hidden={hidden} result="verify" small />
          <p className="small muted">Results released to a person&apos;s grant are sealed in that person&apos;s own log, which they can read on their receipts page.</p>
        </div>
      </section>

      <section className="section tight" aria-labelledby="key">
        <div className="section-head"><h2 id="key">API key</h2></div>
        <div className="stack">
          <p><code>{app.key_prefix}…</code> (shown in full only when created or rotated)</p>
          <ActionForm action={rotateKeyAction} submit="Rotate API key" hidden={hidden} result="key" small tone="danger" />
        </div>
      </section>
    </>
  );
}
