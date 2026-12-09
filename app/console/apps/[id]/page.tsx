import Link from "next/link";
import { getBranding } from "@/lib/branding";
import { agentBudget, agentNames, listAgents } from "@/lib/agents";
import { Agents } from "../../Agents";
import { Logo, hasLogo } from "@/app/components/Logo";
import type { LogoName } from "@/app/components/logos";
import { Branding } from "../../Branding";
import { listConnections, listGrants, ownerOfApp } from "@/lib/apps";
import { listAppEvents, usageSummary } from "@/lib/audit";
import { defHash } from "@/lib/config";
import { CONTRACTS } from "@/lib/contracts";
import { appUrl } from "@/lib/env";
import { packFor, packId } from "@/lib/packs";
import { requireApp } from "@/lib/session";
import { addConnectorAction, addPackAction, deleteConnectorAction, mintAgentTokenAction, revokeGrantAction, rotateKeyAction, runAction, saveConfigAction, saveOriginsAction, setAllowFieldsAction, testLinkAction, verifyLogAction } from "../../actions";
import { Icon, type IconName } from "../../../components/Icon";
import { ActionForm, ConfigEditor, TryIt } from "../../Forms";
import { PresetFields } from "../../Presets";
import { PROOF_TEXT, SPEC_TEXT, presetCards } from "@/lib/sources/presets";

const EVENT_TONE: Record<string, string> = { "operation.released": "ok", "grant.approved": "ok", "operation.refused": "bad", "operation.blocked": "bad", "grant.declined": "bad", "grant.revoked": "bad" };
/** Plain names for what the log records. The recorded name stays next to it in small type. */
const EVENT_LABEL: Record<string, string> = {
  "operation.released": "Answer released", "operation.refused": "Request refused", "operation.blocked": "Request blocked",
  "grant.approved": "Access approved", "grant.declined": "Access declined", "grant.revoked": "Access ended", "grant.policy_created": "Questions set", "grant.agent_token_issued": "Agent token issued",
  "app.created": "App created", "app.config_changed": "Questions changed", "app.key_rotated": "API key replaced",
};
const KIND_LABEL: Record<string, string> = { candidate_sets: "List to rank", aggregates: "Total, as a range", profiles: "Profile form", checks: "Yes or no check", lookups: "Listed fields of one record" };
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

type Tab = { id: string; label: string; icon: IconName };
type Step = { title: string; text: string; done: boolean; optional?: boolean; tab: string; go: string };

export default async function AppPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string | string[] }> }) {
  const { app } = await requireApp((await params).id);
  const [grants, connectors, events, usage] = await Promise.all([listGrants(app.id), listConnections(ownerOfApp(app.id)), listAppEvents(app.id, 60), usageSummary(app.id)]);
  const branding = await getBranding(app.id);
  const now = Date.now();
  const personal = app.mode === "personal";
  // A company's agents, what each has left of its limits, and the name behind every permission in the log.
  const agents = personal ? [] : await listAgents(app);
  const budgets = Object.fromEntries(await Promise.all(agents.map(async (a) => [a.id, await agentBudget(a)] as const)));
  const names = personal ? new Map<string, { agent_id: string | null; name: string }>() : await agentNames(app.id);
  const activeAgents = agents.filter((a) => a.status === "active");
  const legacy = grants.filter((g) => g.kind === "policy" && !g.subject_id);
  const active = grants.filter((g) => !g.revoked_at && g.expires_at > now);
  const ops = Object.values(CONTRACTS).filter((c) => c.modes.includes(app.mode));
  const base = appUrl();
  const defs = Object.entries(app.config).flatMap(([section, entries]) => Object.entries(entries ?? {}).map(([id, def]) => ({ section, id, title: (def as { title: string }).title, hash: defHash(def) })));
  const hidden = { app_id: app.id };
  const href = (tab: string) => `/console/apps/${app.id}?tab=${tab}`;
  const opTitle = (operation: string) => CONTRACTS[operation]?.title ?? operation;
  const released = usage.reduce((n, u) => n + u.released, 0);
  const refusedCount = usage.reduce((n, u) => n + (u.refused ?? 0), 0);
  const answered = released > 0 || events.some((e) => e.type === "operation.released");

  // The example input for each question uses what this app has registered, so it runs as it stands.
  const firstId = (section: keyof typeof app.config) => Object.keys(app.config[section] ?? {})[0];
  const firstCheck = firstId("checks");
  const exampleInput: Record<string, object> = {
    ...DEFAULT_INPUT,
    ...(firstId("candidate_sets") ? { rank_options: { candidate_set: firstId("candidate_sets"), top_k: 3 } } : {}),
    ...(firstId("aggregates") ? { aggregate: { aggregate: firstId("aggregates") } } : {}),
    ...(firstId("profiles") ? { profile: { profile: firstId("profiles") } } : {}),
    ...(firstCheck ? { check: { check: firstCheck, params: Object.fromEntries(Object.keys(app.config.checks?.[firstCheck]?.params ?? {}).map((k) => [k, k === "order_id" ? "NW-1001" : ""])) } } : {}),
  };

  const tabs: Tab[] = personal ? [
    { id: "overview", label: "Overview", icon: "info" },
    { id: "questions", label: "Questions", icon: "file" },
    { id: "access", label: "Access", icon: "person" },
    { id: "try", label: "Try it", icon: "arrow" },
    { id: "activity", label: "Activity", icon: "calendar" },
    { id: "branding", label: "Branding", icon: "copy" },
    { id: "settings", label: "Settings", icon: "key" },
  ] : [
    { id: "overview", label: "Overview", icon: "info" },
    { id: "data", label: "Sources", icon: "database" },
    { id: "access", label: "AI tools", icon: "person" },
    { id: "questions", label: "Answers", icon: "file" },
    { id: "try", label: "Try it", icon: "arrow" },
    { id: "activity", label: "Log", icon: "calendar" },
    { id: "settings", label: "Settings", icon: "key" },
  ];
  const asked = (await searchParams).tab;
  const tab = tabs.find((t) => t.id === (Array.isArray(asked) ? asked[0] : asked))?.id ?? "overview";

  const steps: Step[] = personal ? [
    { title: "Register questions", text: defs.length > 0 ? `${defs.length} registered.` : "Lists, totals and profile forms. Free time slots need none.", done: defs.length > 0, optional: true, tab: "questions", go: "Open questions" },
    { title: "Add your website address", text: app.origins.length > 0 ? `${app.origins.length} allowed.` : "Only listed addresses may open the approval window.", done: app.origins.length > 0, tab: "settings", go: "Open settings" },
    { title: "Get a first approval", text: grants.length > 0 ? `${active.length} active.` : "Open the approval window with a test link.", done: grants.length > 0, tab: "access", go: "Open access" },
    { title: "See a first answer", text: answered ? "Released. See Activity." : "Run a question and see what your app receives.", done: answered, tab: "try", go: "Try it" },
  ] : [
    { title: "Connect your sources", text: connectors.length > 0 ? `${connectors.length} connected.` : "Sample tables work now. Add your sources later.", done: connectors.length > 0, optional: true, tab: "data", go: "Open sources" },
    { title: "Choose the answers", text: defs.length > 0 ? `${defs.length} registered.` : "Yes or no checks and totals. Start from the example.", done: defs.length > 0, tab: "questions", go: "Open answers" },
    { title: "Add your AI tools", text: grants.length > 0 ? `${activeAgents.length} active.` : "Tick what each AI tool may ask. Each gets a token.", done: grants.length > 0, tab: "access", go: "Open AI tools" },
    { title: "See a first answer", text: answered ? "Released. See the log." : "Run a question and see what the AI tool receives.", done: answered, tab: "try", go: "Try it" },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done && !s.optional);

  return (
    <>
      <header className="page-head c-apphead">
        <Link href="/console" className="c-back"><Icon name="arrow" className="s c-flip" />All apps</Link>
        <div className="row">
          <h1>{app.name}</h1>
          <span className="chip">{personal ? "People approve" : "Your company decides"}</span>
        </div>
      </header>

      <div className="c-layout">
        <nav className="c-tabs" aria-label="Sections of this app">
          {tabs.map((t) => <Link key={t.id} href={href(t.id)} aria-current={tab === t.id ? "page" : undefined} scroll={false}><Icon name={t.icon} className="s" />{t.label}</Link>)}
          <Link href={href("overview")} className="c-tabs-progress" scroll={false}>
            <span className="c-meter" aria-hidden="true"><span style={{ width: `${(doneCount / steps.length) * 100}%` }} /></span>
            <span>Set-up: {doneCount} of {steps.length} done</span>
          </Link>
        </nav>

        <div className="c-pane">
          {tab === "overview" && (
            <section className="stack xl" aria-labelledby="overview">
              {!personal && (
                <div className="c-flow" aria-label="What passes through Relay">
                  <Link href={href("data")} className="c-flow-side">
                    <span className="label">Your sources</span>
                    <span className="c-flow-n measured">{connectors.length + 1}</span>
                    <span className="c-flow-list">
                      <span className="logo-name"><Icon name="database" className="s" />Sample tables</span>
                      {connectors.slice(0, 3).map((c) => <span key={c.id} className="logo-name">{hasLogo(String(c.meta.type)) ? <Logo name={String(c.meta.type) as LogoName} /> : <Icon name="database" className="s" />}{c.label}</span>)}
                    </span>
                  </Link>
                  <div className="c-flow-mid">
                    <span className="label">Relay passed on, last 30 days</span>
                    <span className="c-flow-big measured">{released}</span>
                    <span className="small muted">{released === 1 ? "answer" : "answers"}, and <span className="measured">{refusedCount}</span> refused</span>
                    <Link href={href("activity")} className="small">Open the log</Link>
                  </div>
                  <Link href={href("access")} className="c-flow-side">
                    <span className="label">Your AI tools</span>
                    <span className="c-flow-n measured">{activeAgents.length}</span>
                    <span className="c-flow-list">
                      {activeAgents.slice(0, 4).map((g) => <span key={g.id} className="logo-name"><Icon name="person" className="s" />{g.name}</span>)}
                      {activeAgents.length === 0 ? <span className="small muted">None yet</span> : null}
                    </span>
                  </Link>
                </div>
              )}
              <div className="c-setup">
                <div className="c-setup-head">
                  <div className="stack s">
                    <h2 id="overview">Get set up</h2>
                    <p className="muted">{doneCount === steps.length ? "All done." : !next ? "Only the optional step is left." : "Four steps to a first answer."}</p>
                  </div>
                  <p className="c-setup-count"><span className="measured">{doneCount}</span> of <span className="measured">{steps.length}</span> done</p>
                </div>
                <ol className="c-steps">
                  {steps.map((s, i) => (
                    <li key={s.title} className={s.done ? "done" : undefined}>
                      <span className="c-step-n" aria-hidden="true">{s.done ? <Icon name="check" className="s" /> : i + 1}</span>
                      <div className="stack s">
                        <h3>{s.title}{s.done ? <span className="visually-hidden"> (done)</span> : s.optional ? <span className="chip">Optional</span> : null}</h3>
                        <p className="small muted">{s.text}</p>
                      </div>
                      <Link href={href(s.tab)} className={s === next ? "btn small primary" : "btn small"}>{s.go}</Link>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="stack">
                <h2>How it works</h2>
                <ol className="c-how">
                  {(personal ? [
                    ["Your product asks", "One registered question about one user."],
                    ["The person approves", "Yes or no, in a small window."],
                    ["You get the answer", "Only the answer. Their data stays with them."],
                  ] : [
                    ["An AI tool asks", "One of the questions you ticked for it."],
                    ["Relay checks your data", "It reads one record with your rule."],
                    ["The AI tool gets the answer", "Yes, no or a range. Never the record."],
                  ]).map(([t, d], i) => <li key={t}><span className="c-n">{i + 1}</span><h3>{t}</h3><p className="small muted">{d}</p></li>)}
                </ol>
              </div>

              <div className="stack">
                <h2>At a glance</h2>
                <dl className="kv c-glance">
                  <dt>Questions</dt><dd><span className="measured">{defs.length}</span> <Link href={href("questions")} className="small">See questions</Link></dd>
                  {!personal && <><dt>Sources</dt><dd>Sample tables{connectors.length > 0 ? <> and <span className="measured">{connectors.length}</span> of your own</> : " only"} <Link href={href("data")} className="small">See sources</Link></dd></>}
                  <dt>{personal ? "Active approvals" : "Active AI tools"}</dt><dd><span className="measured">{personal ? active.length : activeAgents.length}</span> <Link href={href("access")} className="small">{personal ? "See access" : "See AI tools"}</Link></dd>
                  <dt>Answers, last 30 days</dt><dd><span className="measured">{released}</span> <Link href={href("activity")} className="small">See activity</Link></dd>
                </dl>
              </div>

              <details className="fold">
                <summary>Technical details</summary>
                <dl className="kv">
                  <dt>App id</dt><dd><code className="instrument">{app.id}</code></dd>
                  <dt>Mode</dt><dd><span className="measured">{app.mode}</span></dd>
                  <dt>API key</dt><dd><code>{app.key_prefix}…</code> (full key shown once)</dd>
                  <dt>Relay address</dt><dd><code>{base}</code></dd>
                </dl>
                <p className="small muted">How to build it in: <a href="/docs">docs</a>. Question rules: <a href="/contracts">contracts</a>.</p>
              </details>
            </section>
          )}

          {tab === "questions" && (
            <section className="stack l" aria-labelledby="questions">
              <div className="c-head">
                <h2 id="questions">{personal ? "Questions this app may ask" : "What AI tools may learn"}</h2>
                <p className="muted">{personal
                  ? "People approve these exact questions. Change one and they must approve again."
                  : "Each AI tool is pinned to the exact questions you ticked. After a change, save its questions again."}</p>
              </div>

              {defs.length === 0 ? (
                <p className="notice"><Icon name="info" /><span>Nothing registered yet. Load the example below and save.</span></p>
              ) : (
                <ul className="ruled c-questions">
                  {defs.map((d) => (
                    <li key={d.section + d.id}>
                      <div className="stack s">
                        <h3>{d.title}</h3>
                        <p className="small muted">{KIND_LABEL[d.section] ?? d.section.replace(/_/g, " ")}</p>
                      </div>
                      <p className="c-tech small muted">Id <code>{d.id}</code> Fingerprint <code className="instrument">{d.hash}</code></p>
                    </li>
                  ))}
                </ul>
              )}

              <details className="fold" open>
                <summary>{defs.length === 0 ? "Add questions" : "Edit questions"}</summary>
                <ConfigEditor action={saveConfigAction} appId={app.id} initial={JSON.stringify(app.config, null, 2)} empty={defs.length === 0}
                  example={JSON.stringify(personal ? PERSONAL_EXAMPLE : COMPANY_EXAMPLE, null, 2)}
                  exampleNote={personal ? "Courses to rank, a groceries total, a profile form. Replaces the editor." : "A refund check and a customer count on sample tables. Replaces the editor."}
                  okText={personal ? "Saved. People must approve changed questions again." : "Saved. AI tools need their changed questions saved again."} />
              </details>

              <details className="fold">
                <summary>Kinds of question</summary>
                <ul className="ruled c-questions">
                  {ops.map((o) => <li key={o.operation}><div className="stack s"><h3>{o.title}</h3><p className="small muted">{o.summary}</p></div><p className="c-tech small muted">Operation <span className="measured">{o.operation}</span></p></li>)}
                </ul>
                <p className="small muted">Rules: <a href="/contracts">contracts</a>. Shapes: <a href="/docs">docs</a>.</p>
              </details>
            </section>
          )}

          {tab === "data" && !personal && (
            <section className="stack l" aria-labelledby="data">
              <div className="c-head">
                <h2 id="data">Your sources</h2>
                <p className="muted">Connect each source once, for every AI tool. Use a read-only user or key.</p>
              </div>
              <div className="table-wrap"><table><thead><tr><th>Source</th><th>Type</th><th>Id</th><th><span className="visually-hidden">Actions</span></th></tr></thead><tbody>
                <tr><td>Sample tables<br /><span className="small muted">Demo orders and customers</span></td><td className="muted">built in</td><td><code>sample</code></td><td></td></tr>
                {connectors.map((c) => <tr key={c.id}><td><span className="logo-name">{hasLogo(String(c.meta.type)) ? <Logo name={String(c.meta.type) as LogoName} /> : null}{c.label}</span></td><td className="muted">{String(c.meta.type)}</td><td><code className="instrument">{c.id}</code></td><td className="actions-cell"><form action={deleteConnectorAction}><input type="hidden" name="app_id" value={app.id} /><input type="hidden" name="connector_id" value={c.id} /><button className="btn small danger"><Icon name="trash" className="s" />Remove</button></form></td></tr>)}
              </tbody></table></div>

              {connectors.filter((c) => packFor(String(c.meta.type))).map((c) => {
                const pack = packFor(String(c.meta.type))!;
                const have = (q: (typeof pack.questions)[number]) => Boolean(app.config.checks?.[packId(pack, q)] ?? app.config.lookups?.[packId(pack, q)]);
                return (
                  <div key={c.id} className="stack c-pack">
                    <div className="stack s">
                      <h3>Ready-made questions for {c.label}</h3>
                      <p className="small muted">Written from the {pack.name} API reference. Not run with a real account yet.</p>
                    </div>
                    <ActionForm action={addPackAction} submit="Add ticked questions" tone="plain" hidden={{ ...hidden, connector_id: c.id }} okText="Added. Now tick them for an AI tool." wide>
                      <div className="c-picks">
                        {pack.questions.map((q) => (
                          <label key={q.id} className="choice">
                            <input type="checkbox" name="q" value={q.id} defaultChecked={!have(q)} disabled={have(q)} />
                            <span>{q.def.title}<span className="small muted"> {q.team}, {q.kind === "check" ? "yes or no" : "listed fields"}{have(q) ? ", added" : ""}</span></span>
                          </label>
                        ))}
                      </div>
                    </ActionForm>
                  </div>
                );
              })}

              <div className="c-head">
                <h2>Add a source</h2>
                <p className="muted">Keys are stored encrypted. AI tools never see them.</p>
              </div>
              <div className="panels c2">
                <div className="stack"><h3><Logo name="stripe" label /></h3>
                  <p className="small muted">Payments, invoices, subscriptions.</p>
                  <ActionForm action={addConnectorAction} submit="Add Stripe" tone="plain" hidden={{ ...hidden, type: "stripe" }} result="connector">
                    <label className="field"><span>Name</span><input type="text" name="label" placeholder="Stripe" /></label>
                    <label className="field"><span>Restricted key, read-only</span><input type="password" name="key" placeholder="rk_live_…" autoComplete="off" required /></label>
                  </ActionForm>
                </div>
                <div className="stack"><h3><Logo name="hubspot" label /></h3>
                  <p className="small muted">Contacts, companies, deals, tickets.</p>
                  <ActionForm action={addConnectorAction} submit="Add HubSpot" tone="plain" hidden={{ ...hidden, type: "hubspot" }} result="connector">
                    <label className="field"><span>Name</span><input type="text" name="label" placeholder="HubSpot" /></label>
                    <label className="field"><span>Access token with read scopes</span><input type="password" name="token" autoComplete="off" required /></label>
                  </ActionForm>
                </div>
                <div className="stack"><h3><Logo name="shopify" label /></h3>
                  <p className="small muted">Orders, payment and shipping status.</p>
                  <ActionForm action={addConnectorAction} submit="Add Shopify" tone="plain" hidden={{ ...hidden, type: "preset", preset: "shopify" }} result="connector">
                    <label className="field"><span>Name</span><input type="text" name="label" placeholder="Shopify" /></label>
                    <label className="field"><span>Shop name</span><input type="text" name="account" placeholder="your-shop (before .myshopify.com)" autoComplete="off" required /></label>
                    <label className="field"><span>Admin API access token with read_orders</span><input type="password" name="token" autoComplete="off" required /></label>
                  </ActionForm>
                </div>
                <div className="stack"><h3><Logo name="personio" label /></h3>
                  <p className="small muted">People and employments.</p>
                  <ActionForm action={addConnectorAction} submit="Add Personio" tone="plain" hidden={{ ...hidden, type: "preset", preset: "personio" }} result="connector">
                    <label className="field"><span>Name</span><input type="text" name="label" placeholder="Personio" /></label>
                    <label className="field"><span>Client ID</span><input type="text" name="user" placeholder="From API credentials" autoComplete="off" required /></label>
                    <label className="field"><span>Client secret</span><input type="password" name="token" autoComplete="off" required /></label>
                  </ActionForm>
                </div>
              </div>
              <details className="fold">
                <summary>More sources ({presetCards().length} in the list)</summary>
                <ActionForm action={addConnectorAction} submit="Add tool" tone="plain" hidden={{ ...hidden, type: "preset" }} result="connector">
                  <PresetFields presets={presetCards()} proof={PROOF_TEXT} spec={SPEC_TEXT} />
                </ActionForm>
              </details>
              <details className="fold">
                <summary>Your own database, API or MCP server</summary>
                <div className="panels c2">
                  <div className="stack"><h3>Postgres database</h3>
                    <ActionForm action={addConnectorAction} submit="Add database" tone="plain" hidden={{ ...hidden, type: "postgres" }} result="connector">
                      <label className="field"><span>Name</span><input type="text" name="label" placeholder="Orders database" /></label>
                      <label className="field"><span>Connection string</span><input type="password" name="url" placeholder="postgres://readonly_user:…@db.example.com:5432/shop" autoComplete="off" required /></label>
                    </ActionForm>
                  </div>
                  <div className="stack"><h3>REST API</h3>
                    <ActionForm action={addConnectorAction} submit="Add API" tone="plain" hidden={{ ...hidden, type: "rest" }} result="connector">
                      <label className="field"><span>Name</span><input type="text" name="label" placeholder="Orders API" /></label>
                      <label className="field"><span>Base address</span><input type="url" name="base_url" placeholder="https://api.example.com/v1" required /></label>
                      <label className="field"><span>Auth header name (optional)</span><input type="text" name="header_name" placeholder="Authorization" /></label>
                      <label className="field"><span>Auth header value</span><input type="password" name="header_value" autoComplete="off" /></label>
                    </ActionForm>
                  </div>
                  <div className="stack"><h3>MCP server</h3>
                    <ActionForm action={addConnectorAction} submit="Add server" tone="plain" hidden={{ ...hidden, type: "mcp" }} result="connector">
                      <label className="field"><span>Name</span><input type="text" name="label" placeholder="Orders tools" /></label>
                      <label className="field"><span>Server address</span><input type="url" name="url" placeholder="https://mcp.example.com/mcp" required /></label>
                      <label className="field"><span>Auth header name (optional)</span><input type="text" name="header_name" placeholder="Authorization" /></label>
                      <label className="field"><span>Auth header value</span><input type="password" name="header_value" autoComplete="off" /></label>
                    </ActionForm>
                  </div>
                </div>
              </details>
            </section>
          )}

          {tab === "access" && !personal && (
            <Agents appId={app.id} agents={agents} budgets={budgets} legacy={legacy} questionsHref={href("questions")}
              checks={Object.entries(app.config.checks ?? {}).map(([id, d]) => ({ id, title: d.title }))}
              totals={Object.entries(app.config.aggregates ?? {}).filter(([, d]) => d.kind === "company").map(([id, d]) => ({ id, title: d.title }))}
              lookups={app.allow_fields ? Object.entries(app.config.lookups ?? {}).map(([id, d]) => ({ id, title: d.title })) : []} />
          )}

          {tab === "access" && personal && (
            <section className="stack l" aria-labelledby="access">
              <div className="c-head">
                <h2 id="access">Who has approved</h2>
                <p className="muted">One line (a grant) per approval. You can end any of them.</p>
              </div>
              <div className="table-wrap"><table><thead><tr><th>Who</th><th>May ask</th><th>Status</th><th>Ends</th><th><span className="visually-hidden">Actions</span></th></tr></thead><tbody>
                {grants.map((g) => {
                  const status = g.revoked_at ? "revoked" : g.expires_at <= now ? "expired" : "active";
                  return (<tr key={g.id}><td>{g.kind === "policy" ? g.label : "A person"}<br /><code className="instrument">{g.id}</code></td><td>{g.operations.map(opTitle).join(", ")}<br /><span className="measured small muted">{g.operations.join(", ")}</span></td><td><span className={status === "active" ? "chip ok" : status === "revoked" ? "chip bad" : "chip"}>{status === "revoked" ? "ended" : status}</span></td><td className="small muted nowrap">{when(g.expires_at)}</td>
                    <td className="actions-cell">{status === "active" && <div className="row top"><ActionForm action={mintAgentTokenAction} submit="Get agent token" hidden={{ ...hidden, grant_id: g.id }} result="agent" small inline /><form action={revokeGrantAction}><input type="hidden" name="app_id" value={app.id} /><input type="hidden" name="grant_id" value={g.id} /><button className="btn small danger">End access</button></form></div>}</td></tr>);
                })}
                {grants.length === 0 && <tr><td colSpan={5} className="muted">{personal ? "No approvals yet. Create a test link below." : "No permissions yet. Create one below."}</td></tr>}
              </tbody></table></div>
              {grants.length > 0 && <p className="small muted">A token lets an AI tool ask under that line. End access stops both at once.</p>}

              <>
                  <div className="panel stack"><h3>Try the approval window</h3><p>A one-time link opens the window your users see.</p>
                    <ActionForm action={testLinkAction} submit="Create test link" hidden={hidden} result="link">
                      <fieldset className="c-fieldset"><legend>Questions</legend><div className="choices">{ops.map((o) => <label key={o.operation} className="choice"><input type="checkbox" name="operations" value={o.operation} defaultChecked={o.operation === "find_slots"} /><span>{o.title}</span></label>)}</div></fieldset>
                      <label className="field"><span>Test person id</span><input type="text" name="subject" defaultValue="console-test-user" /><small>Any name. It stands in for a user id.</small></label>
                    </ActionForm>
                  </div>
                  <details className="fold">
                    <summary>Ask from your product</summary>
                    <p>Steps: <a href="/docs">docs</a>. <code>origin</code> must be listed under <Link href={href("settings")}>Settings</Link>.</p>
                    <pre>{`curl -X POST ${base}/api/v1/link-tokens \\
  -H "Authorization: Bearer ${app.key_prefix}…" \\
  -H "content-type: application/json" \\
  -d '{"subject":"your-user-id","operations":["find_slots"],
       "origin":"${app.origins[0] ?? "https://your-site.example"}"}'`}</pre>
                  </details>
                </>
            </section>
          )}

          {tab === "try" && (
            <section className="stack l" aria-labelledby="try">
              <div className="c-head">
                <h2 id="try">Try a question</h2>
                <p className="muted">A real call: logged and counted towards the limits.</p>
              </div>
              {active.length === 0 ? (
                <div className="notice"><Icon name="info" /><div className="stack s"><p>{personal ? "A question needs an approval first." : "A question needs an AI tool first."}</p><div><Link href={href("access")} className="btn small primary">{personal ? "Get an approval" : "Add an AI tool"}</Link></div></div></div>
              ) : (
                <div className="panel">
                  <TryIt action={runAction} appId={app.id}
                    grants={active.map((g) => ({ id: g.id, who: g.kind === "policy" ? g.label : "A person", operations: g.operations }))}
                    questions={ops.map((o) => ({ operation: o.operation, title: o.title, summary: o.summary, example: JSON.stringify(exampleInput[o.operation], null, 2) }))} />
                </div>
              )}
              <p className="notice"><Icon name="external" /><span>No set-up? Try the <a href="/playground">public playground</a> on sample data.</span></p>
            </section>
          )}

          {tab === "activity" && (
            <section className="stack l" aria-labelledby="activity">
              <div className="c-head">
                <h2 id="activity">Activity</h2>
                <p className="muted">{personal ? "Every request is recorded, refused ones too, in a sealed chain." : "One sealed log: which AI tool asked what, and what was released."}</p>
              </div>
              <div className="stack">
                <h3>Last 30 days</h3>
                <div className="table-wrap"><table><thead><tr><th>Question</th><th>Released</th><th>Refused</th><th>Bits</th></tr></thead><tbody>
                  {usage.map((u) => <tr key={u.operation}><td>{opTitle(u.operation)}<br /><span className="measured small muted">{u.operation}</span></td><td className="measured instrument">{u.released}</td><td className="measured instrument">{u.refused}</td><td className="measured instrument">{u.bits.toFixed(1)}</td></tr>)}
                  {usage.length === 0 && <tr><td colSpan={4} className="muted">No calls in the last 30 days.</td></tr>}
                </tbody></table></div>
                <p className="small muted">A yes or no is one bit. Limits: <a href="/contracts">contracts</a>.</p>
              </div>
              <div className="stack">
                <h3>Latest events</h3>
                <div className="table-wrap"><table><thead><tr><th>When</th><th>{personal ? "Under" : "Agent"}</th><th>Event</th><th>Question</th><th>{personal ? "Detail" : "Released"}</th></tr></thead><tbody>
                  {events.map((e) => {
                    const who = e.grant_id ? names.get(e.grant_id) : undefined;
                    const asked = e.detail.input?.check ?? e.detail.input?.aggregate ?? e.detail.input?.lookup;
                    return (
                      <tr key={e.id}>
                        <td className="small muted nowrap">{when(e.ts)}</td>
                        <td>{who ? <>{who.name}<br /></> : null}{e.grant_id ? <code className="instrument">{who?.agent_id ?? e.grant_id}</code> : ""}</td>
                        <td><span className={EVENT_TONE[e.type] ? `chip ${EVENT_TONE[e.type]}` : "chip"}>{EVENT_LABEL[e.type] ?? e.type}</span>{EVENT_LABEL[e.type] ? <><br /><span className="measured small muted">{e.type}</span></> : null}</td>
                        <td>{e.operation ? <>{typeof asked === "string" ? (app.config.checks?.[asked]?.title ?? app.config.aggregates?.[asked]?.title ?? app.config.lookups?.[asked]?.title ?? opTitle(e.operation)) : opTitle(e.operation)}<br /><span className="measured small muted">{e.operation}{typeof asked === "string" ? ` ${asked}` : ""}</span></> : ""}</td>
                        <td className="small muted">{e.type === "operation.released"
                          ? <>{!personal && e.detail.output !== undefined ? <><span className="measured instrument">{JSON.stringify(e.detail.output)}</span><br /></> : null}{e.detail.bits} bits, {e.detail.channel}, receipt <span className="measured instrument">{e.id}</span></>
                          : e.detail.code ? <><span className="measured">{e.detail.code}</span>{e.detail.channel ? `, ${e.detail.channel}` : ""}</> : e.type === "grant.policy_created" && e.detail.scope ? <span className="measured">{[...Object.keys(e.detail.scope.checks ?? {}), ...Object.keys(e.detail.scope.aggregates ?? {}), ...Object.keys(e.detail.scope.lookups ?? {})].join(", ")}</span> : e.detail.reason ?? ""}</td>
                      </tr>
                    );
                  })}
                  {events.length === 0 && <tr><td colSpan={5} className="muted">No activity yet.</td></tr>}
                </tbody></table></div>
              </div>
              <div className="stack s">
                <h3>Check the log</h3>
                <ActionForm action={verifyLogAction} submit="Verify this app's log" hidden={hidden} result="verify" small />
              </div>
              <p className="small muted">Answers for a person are sealed in their own log, on their receipts page.</p>
            </section>
          )}

          {tab === "branding" && personal && (
            <section className="stack l" aria-labelledby="branding">
              <div className="c-head">
                <h2 id="branding">Approval window branding</h2>
                <p className="muted">Show your logo in place of Relay&apos;s. Free for now: billing is not built yet.</p>
              </div>
              <Branding appId={app.id} appName={app.name} initial={{ logo: branding.logo ?? null, hide_relay: !!branding.hide_relay, source: branding.source ?? null }} />
            </section>
          )}

          {tab === "settings" && (
            <section className="stack xl" aria-labelledby="settings">
              <div className="c-head">
                <h2 id="settings">Settings</h2>
                <p className="muted">Your developer needs these once.</p>
              </div>
              {personal && (
                <div className="stack">
                  <h3>Allowed web addresses</h3>
                  <p className="small muted">The approval window opens only on these addresses (origins).</p>
                  <ActionForm action={saveOriginsAction} submit="Save addresses" hidden={hidden} small>
                    <label className="field"><span>Addresses, separated by spaces</span><input type="text" name="origins" defaultValue={app.origins.join(" ")} placeholder="https://app.example.com" /></label>
                  </ActionForm>
                </div>
              )}
              {!personal && (
                <div className="stack">
                  <h3>Field lookups</h3>
                  <p>{app.allow_fields ? <span className="chip ok">on</span> : <span className="chip">off</span>} Lets an AI tool read a few listed fields of one record.</p>
                  <p className="small muted">Off by default. An early feature: only dates, numbers, yes or no and words you list. No free text.</p>
                  <ActionForm action={setAllowFieldsAction} submit={app.allow_fields ? "Switch off" : "Switch on"} hidden={{ ...hidden, on: app.allow_fields ? "false" : "true" }} okText="Saved." small tone={app.allow_fields ? "danger" : undefined} />
                </div>
              )}
              <div className="stack">
                <h3>API key</h3>
                <p><code>{app.key_prefix}…</code> (full key shown once)</p>
                <p className="small muted">Keep it on your server, never in a web page. Rotating stops the old key at once.</p>
                <ActionForm action={rotateKeyAction} submit="Rotate API key" hidden={hidden} result="key" small tone="danger" />
              </div>
              <div className="stack">
                <h3>Identifiers</h3>
                <dl className="kv">
                  <dt>App id</dt><dd><code className="instrument">{app.id}</code></dd>
                  <dt>Mode</dt><dd><span className="measured">{app.mode}</span></dd>
                  <dt>Relay address</dt><dd><code>{base}</code></dd>
                </dl>
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
