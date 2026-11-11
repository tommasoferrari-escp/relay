import Link from "next/link";
import { getBranding } from "@/lib/branding";
import { Branding } from "../../Branding";
import { listConnections, listGrants, ownerOfApp } from "@/lib/apps";
import { listAppEvents, usageSummary } from "@/lib/audit";
import { defHash } from "@/lib/config";
import { CONTRACTS } from "@/lib/contracts";
import { appUrl } from "@/lib/env";
import { requireApp } from "@/lib/session";
import { addConnectorAction, createPolicyGrantAction, deleteConnectorAction, mintAgentTokenAction, revokeGrantAction, rotateKeyAction, runAction, saveConfigAction, saveOriginsAction, testLinkAction, verifyLogAction } from "../../actions";
import { Icon, type IconName } from "../../../components/Icon";
import { ActionForm, ConfigEditor, TryIt } from "../../Forms";

const EVENT_TONE: Record<string, string> = { "operation.released": "ok", "grant.approved": "ok", "operation.refused": "bad", "operation.blocked": "bad", "grant.declined": "bad", "grant.revoked": "bad" };
/** Plain names for what the log records. The recorded name stays next to it in small type. */
const EVENT_LABEL: Record<string, string> = {
  "operation.released": "Answer released", "operation.refused": "Request refused", "operation.blocked": "Request blocked",
  "grant.approved": "Access approved", "grant.declined": "Access declined", "grant.revoked": "Access ended", "grant.policy_created": "Permission created", "grant.agent_token_issued": "Agent token issued",
  "app.created": "App created", "app.config_changed": "Questions changed", "app.key_rotated": "API key replaced",
};
const KIND_LABEL: Record<string, string> = { candidate_sets: "List to rank", aggregates: "Total, as a range", profiles: "Profile form", checks: "Yes or no check" };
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
  const active = grants.filter((g) => !g.revoked_at && g.expires_at > now);
  const ops = Object.values(CONTRACTS).filter((c) => c.modes.includes(app.mode));
  const base = appUrl();
  const defs = Object.entries(app.config).flatMap(([section, entries]) => Object.entries(entries ?? {}).map(([id, def]) => ({ section, id, title: (def as { title: string }).title, hash: defHash(def) })));
  const hidden = { app_id: app.id };
  const personal = app.mode === "personal";
  const href = (tab: string) => `/console/apps/${app.id}?tab=${tab}`;
  const opTitle = (operation: string) => CONTRACTS[operation]?.title ?? operation;
  const released = usage.reduce((n, u) => n + u.released, 0);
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

  const tabs: Tab[] = [
    { id: "overview", label: "Overview", icon: "info" },
    { id: "questions", label: "Questions", icon: "file" },
    ...(personal ? [] : [{ id: "data", label: "Data", icon: "database" } as Tab]),
    { id: "access", label: "Access", icon: "person" },
    { id: "try", label: "Try it", icon: "arrow" },
    { id: "activity", label: "Activity", icon: "calendar" },
    ...(personal ? [{ id: "branding", label: "Branding", icon: "copy" } as Tab] : []),
    { id: "settings", label: "Settings", icon: "key" },
  ];
  const asked = (await searchParams).tab;
  const tab = tabs.find((t) => t.id === (Array.isArray(asked) ? asked[0] : asked))?.id ?? "overview";

  const steps: Step[] = personal ? [
    { title: "Say what this app may ask", text: defs.length > 0 ? `${defs.length} registered. People see these exact questions before they approve.` : "Register the lists, totals and profile forms your app wants answers about. Finding free time slots needs nothing registered, so you can skip this if that is all you ask.", done: defs.length > 0, optional: true, tab: "questions", go: "Open questions" },
    { title: "Add your website's address", text: app.origins.length > 0 ? `${app.origins.length} address${app.origins.length === 1 ? "" : "es"} may open the approval window.` : "Only web addresses you list may open the approval window, so nobody else can show it in your name.", done: app.origins.length > 0, tab: "settings", go: "Open settings" },
    { title: "Get a first approval", text: grants.length > 0 ? `${active.length} active approval${active.length === 1 ? "" : "s"}.` : "Open the approval window yourself with a test link and approve, exactly as your users will.", done: grants.length > 0, tab: "access", go: "Open access" },
    { title: "See a first answer", text: answered ? "An answer has been released. Every call is listed under Activity." : "Run a question and see exactly what your app receives, and what it never sees.", done: answered, tab: "try", go: "Try it" },
  ] : [
    { title: "Say what the agent may ask", text: defs.length > 0 ? `${defs.length} registered. The agent can ask these and nothing else.` : "Register the yes or no checks and the totals. The fastest start is the working example.", done: defs.length > 0, tab: "questions", go: "Open questions" },
    { title: "Connect your own data", text: connectors.length > 0 ? `${connectors.length} connected.` : "The built-in sample tables work straight away, so you can do this later. Connect a database or an API when you are ready for real data.", done: connectors.length > 0, optional: true, tab: "data", go: "Open data" },
    { title: "Give an agent permission", text: grants.length > 0 ? `${active.length} active permission${active.length === 1 ? "" : "s"}.` : "Create a permission that says which questions an agent may ask and for how long.", done: grants.length > 0, tab: "access", go: "Open access" },
    { title: "See a first answer", text: answered ? "An answer has been released. Every call is listed under Activity." : "Run a question and see exactly what the agent receives, and what it never sees.", done: answered, tab: "try", go: "Try it" },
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
              <div className="c-setup">
                <div className="c-setup-head">
                  <div className="stack s">
                    <h2 id="overview">Get set up</h2>
                    <p className="muted">{doneCount === steps.length ? "Everything is in place. This list stays here so you can jump back to any part." : !next ? "Everything you need is in place. The optional step can wait until you want it." : personal ? "Four steps from a new app to a first answer a person approved." : "Four steps from a new app to a first answer for your agent."}</p>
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
                <h2>How this app works</h2>
                <ol className="c-how">
                  {(personal ? [
                    ["Your product asks", "It sends one of the questions registered here, about one of your users."],
                    ["The person approves", "They see the question in a small window and say yes or no."],
                    ["You get the answer", "Only the answer reaches you. Their calendar, bank and files stay with them."],
                  ] : [
                    ["An agent asks", "For example an AI support agent asks one of the questions registered here."],
                    ["Relay checks your data", "It reads the one record it needs with the rule you wrote."],
                    ["The agent gets the answer", "A yes or no with a reason, or a rough range. The record itself stays with you."],
                  ]).map(([t, d], i) => <li key={t}><span className="c-n">{i + 1}</span><h3>{t}</h3><p className="small muted">{d}</p></li>)}
                </ol>
              </div>

              <div className="stack">
                <h2>At a glance</h2>
                <dl className="kv c-glance">
                  <dt>Questions registered</dt><dd><span className="measured">{defs.length}</span> <Link href={href("questions")} className="small">See questions</Link></dd>
                  {!personal && <><dt>Data sources</dt><dd>Sample tables{connectors.length > 0 ? <> and <span className="measured">{connectors.length}</span> of your own</> : " only"} <Link href={href("data")} className="small">See data</Link></dd></>}
                  <dt>{personal ? "Active approvals" : "Active permissions"}</dt><dd><span className="measured">{active.length}</span> <Link href={href("access")} className="small">See access</Link></dd>
                  <dt>Answers released, last 30 days</dt><dd><span className="measured">{released}</span> <Link href={href("activity")} className="small">See activity</Link></dd>
                </dl>
              </div>

              <details className="fold">
                <summary>Technical details for your developer</summary>
                <dl className="kv">
                  <dt>App id</dt><dd><code className="instrument">{app.id}</code></dd>
                  <dt>Mode</dt><dd><span className="measured">{app.mode}</span></dd>
                  <dt>API key</dt><dd><code>{app.key_prefix}…</code> (shown in full only when created or rotated)</dd>
                  <dt>Relay address</dt><dd><code>{base}</code></dd>
                </dl>
                <p className="small muted">The steps to build this into a product are in the <a href="/docs">docs</a>. The fixed rules of every question are in the <a href="/contracts">contract catalogue</a>.</p>
              </details>
            </section>
          )}

          {tab === "questions" && (
            <section className="stack l" aria-labelledby="questions">
              <div className="c-head">
                <h2 id="questions">Questions this app may ask</h2>
                <p className="muted">{personal
                  ? "This is the full list of what your app can ask about a person. You need it before you ask for a ranking, a total or profile facts. People approve these exact questions. If you change one, existing approvals for it stop working until the person approves again."
                  : "This is the full list of what an agent can ask about your data. You need it before you create a permission. A permission pins these exact questions. If you change one, create a new permission."}</p>
              </div>

              {defs.length === 0 ? (
                <p className="notice"><Icon name="info" /><span>Nothing registered yet. Load the example below and save it to start.</span></p>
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
                  exampleNote={personal ? "A list of courses to rank, a monthly groceries total and a short profile form. It replaces what is in the editor." : "A refund check and a customer count, both on the built-in sample tables. It replaces what is in the editor."}
                  okText={personal ? "Saved. People approve these exact questions; changing one means asking them again." : "Saved. A permission pins these exact questions; after a change, create a new permission."} />
              </details>

              <details className="fold">
                <summary>The kinds of question Relay can answer for this app</summary>
                <ul className="ruled c-questions">
                  {ops.map((o) => <li key={o.operation}><div className="stack s"><h3>{o.title}</h3><p className="small muted">{o.summary}</p></div><p className="c-tech small muted">Operation <span className="measured">{o.operation}</span></p></li>)}
                </ul>
                <p className="small muted">The full rules for each are in the <a href="/contracts">contract catalogue</a>; the shapes are in the <a href="/docs">docs</a>.</p>
              </details>
            </section>
          )}

          {tab === "data" && !personal && (
            <section className="stack l" aria-labelledby="data">
              <div className="c-head">
                <h2 id="data">Your data</h2>
                <p className="muted">This is where Relay looks up the answers. You need it once you move from the sample tables to your own records. Relay reads one record per check, with your query and the agent&apos;s values passed as parameters. Use a read-only database user.</p>
              </div>
              <div className="table-wrap"><table><thead><tr><th>Source</th><th>Type</th><th>Id to use in questions</th><th><span className="visually-hidden">Actions</span></th></tr></thead><tbody>
                <tr><td>Sample tables<br /><span className="small muted">Demo orders and customers, so you can try checks first</span></td><td className="muted">built in</td><td><code>sample</code></td><td></td></tr>
                {connectors.map((c) => <tr key={c.id}><td>{c.label}</td><td className="muted">{String(c.meta.type)}</td><td><code className="instrument">{c.id}</code></td><td className="actions-cell"><form action={deleteConnectorAction}><input type="hidden" name="app_id" value={app.id} /><input type="hidden" name="connector_id" value={c.id} /><button className="btn small danger"><Icon name="trash" className="s" />Remove</button></form></td></tr>)}
              </tbody></table></div>
              <div className="panels c2">
                <div className="stack"><h3>Add a Postgres database</h3>
                  <ActionForm action={addConnectorAction} submit="Add database" tone="plain" hidden={{ ...hidden, type: "postgres" }} result="connector">
                    <label className="field"><span>Name</span><input type="text" name="label" placeholder="Orders database" /></label>
                    <label className="field"><span>Connection string (stored encrypted)</span><input type="password" name="url" placeholder="postgres://readonly_user:…@db.example.com:5432/shop" autoComplete="off" required /></label>
                  </ActionForm>
                </div>
                <div className="stack"><h3>Add a REST API</h3>
                  <ActionForm action={addConnectorAction} submit="Add API" tone="plain" hidden={{ ...hidden, type: "rest" }} result="connector">
                    <label className="field"><span>Name</span><input type="text" name="label" placeholder="Orders API" /></label>
                    <label className="field"><span>Base address</span><input type="url" name="base_url" placeholder="https://api.example.com/v1" required /></label>
                    <label className="field"><span>Auth header name (optional)</span><input type="text" name="header_name" placeholder="Authorization" /></label>
                    <label className="field"><span>Auth header value (stored encrypted)</span><input type="password" name="header_value" autoComplete="off" /></label>
                  </ActionForm>
                </div>
              </div>
            </section>
          )}

          {tab === "access" && (
            <section className="stack l" aria-labelledby="access">
              <div className="c-head">
                <h2 id="access">{personal ? "Who has approved" : "Who may ask"}</h2>
                <p className="muted">{personal
                  ? "Each time a person approves, one line appears here with the questions they allowed and the date it ends. You need this page to test the approval window and to end an approval. Developers call one line a grant."
                  : "A permission lets an AI agent ask the registered questions until a date you choose. You need one before any agent can ask. You can end it at any time. Developers call it a policy grant."}</p>
              </div>
              <div className="table-wrap"><table><thead><tr><th>Who</th><th>May ask</th><th>Status</th><th>Ends</th><th><span className="visually-hidden">Actions</span></th></tr></thead><tbody>
                {grants.map((g) => {
                  const status = g.revoked_at ? "revoked" : g.expires_at <= now ? "expired" : "active";
                  return (<tr key={g.id}><td>{g.kind === "policy" ? g.label : "A person"}<br /><code className="instrument">{g.id}</code></td><td>{g.operations.map(opTitle).join(", ")}<br /><span className="measured small muted">{g.operations.join(", ")}</span></td><td><span className={status === "active" ? "chip ok" : status === "revoked" ? "chip bad" : "chip"}>{status === "revoked" ? "ended" : status}</span></td><td className="small muted nowrap">{when(g.expires_at)}</td>
                    <td className="actions-cell">{status === "active" && <div className="row top"><ActionForm action={mintAgentTokenAction} submit="Get agent token" hidden={{ ...hidden, grant_id: g.id }} result="agent" small inline /><form action={revokeGrantAction}><input type="hidden" name="app_id" value={app.id} /><input type="hidden" name="grant_id" value={g.id} /><button className="btn small danger">End access</button></form></div>}</td></tr>);
                })}
                {grants.length === 0 && <tr><td colSpan={5} className="muted">{personal ? "Nobody has approved yet. Create a test link below to be the first." : "No permissions yet. Create the first one below."}</td></tr>}
              </tbody></table></div>
              {grants.length > 0 && <p className="small muted">An agent token is the password an AI agent, for example Claude Code, uses to ask under one line above. End access stops that line and its token at once.</p>}

              {personal ? (
                <>
                  <div className="panel stack"><h3>Try the approval window now</h3><p>Creates a one-time link for a test person and opens the same window your users will see. After you approve, the approval appears in the list above.</p>
                    <ActionForm action={testLinkAction} submit="Create test link" hidden={hidden} result="link">
                      <fieldset className="c-fieldset"><legend>Questions to ask for</legend><div className="choices">{ops.map((o) => <label key={o.operation} className="choice"><input type="checkbox" name="operations" value={o.operation} defaultChecked={o.operation === "find_slots"} /><span>{o.title}</span></label>)}</div></fieldset>
                      <label className="field"><span>Test person id</span><input type="text" name="subject" defaultValue="console-test-user" /><small>Any name you like. It stands in for the id of one of your users.</small></label>
                    </ActionForm>
                  </div>
                  <details className="fold">
                    <summary>For your developer: asking from your product</summary>
                    <p>Your server creates a link token, your page opens the approval window with the SDK, and the person approves. Full steps are in the <a href="/docs">docs</a>. The web address in <code>origin</code> must be on the list under <Link href={href("settings")}>Settings</Link>.</p>
                    <pre>{`curl -X POST ${base}/api/v1/link-tokens \\
  -H "Authorization: Bearer ${app.key_prefix}…" \\
  -H "content-type: application/json" \\
  -d '{"subject":"your-user-id","operations":["find_slots"],
       "origin":"${app.origins[0] ?? "https://your-site.example"}"}'`}</pre>
                  </details>
                </>
              ) : (
                <div className="panel stack"><h3>Create a permission</h3><p>You decide what an agent may ask. The permission covers every check and total registered right now{defs.length === 0 ? <>, so <Link href={href("questions")}>register your questions</Link> first</> : null}.</p>
                  <ActionForm action={createPolicyGrantAction} submit="Create permission" hidden={hidden} result="grant">
                    <label className="field"><span>Name</span><input type="text" name="label" placeholder="Support agent" required /><small>Who this is for, so you recognise it later.</small></label>
                    <fieldset className="c-fieldset"><legend>Kinds of question allowed</legend><div className="choices">{ops.map((o) => <label key={o.operation} className="choice"><input type="checkbox" name="operations" value={o.operation} defaultChecked /><span>{o.title}</span></label>)}</div></fieldset>
                    <label className="field"><span>Valid for (days)</span><input type="number" name="days" defaultValue={90} min={1} max={365} /></label>
                  </ActionForm>
                </div>
              )}
            </section>
          )}

          {tab === "try" && (
            <section className="stack l" aria-labelledby="try">
              <div className="c-head">
                <h2 id="try">Try a question</h2>
                <p className="muted">Ask one question the way {personal ? "your app" : "an agent"} would and see exactly what comes back. Use it to check your set-up before anything goes live.</p>
              </div>
              <ol className="c-how">
                <li><span className="c-n">1</span><h3>Pick a question</h3><p className="small muted">Choose who you ask as and what you ask. An example is filled in.</p></li>
                <li><span className="c-n">2</span><h3>Relay works it out</h3><p className="small muted">This is a real call on the connected data. It is logged and counts towards the limits.</p></li>
                <li><span className="c-n">3</span><h3>You see both sides</h3><p className="small muted">The answer {personal ? "the app" : "the agent"} receives, next to the receipt Relay keeps.</p></li>
              </ol>
              {active.length === 0 ? (
                <div className="notice"><Icon name="info" /><div className="stack s"><p>{personal ? "A question needs someone who approved it. Get a first approval, then come back here." : "A question needs a permission to run under. Create one, then come back here."}</p><div><Link href={href("access")} className="btn small primary">{personal ? "Get an approval" : "Create a permission"}</Link></div></div></div>
              ) : (
                <div className="panel">
                  <TryIt action={runAction} appId={app.id}
                    grants={active.map((g) => ({ id: g.id, who: g.kind === "policy" ? g.label : "A person", operations: g.operations }))}
                    questions={ops.map((o) => ({ operation: o.operation, title: o.title, summary: o.summary, example: JSON.stringify(exampleInput[o.operation], null, 2) }))} />
                </div>
              )}
              <p className="notice"><Icon name="external" /><span>Just exploring? The <a href="/playground">public playground</a> runs questions on sample data with no sign-in and no set-up.</span></p>
            </section>
          )}

          {tab === "activity" && (
            <section className="stack l" aria-labelledby="activity">
              <div className="c-head">
                <h2 id="activity">Activity</h2>
                <p className="muted">The record of everything that happened in this app. Look here to see what was asked, what was answered and what was refused. Every request is recorded, including refused ones. Entries are sealed in a chain, so a later edit shows.</p>
              </div>
              <div className="stack">
                <h3>Last 30 days, by kind of question</h3>
                <div className="table-wrap"><table><thead><tr><th>Question</th><th>Answers released</th><th>Requests refused</th><th>Bits disclosed</th></tr></thead><tbody>
                  {usage.map((u) => <tr key={u.operation}><td>{opTitle(u.operation)}<br /><span className="measured small muted">{u.operation}</span></td><td className="measured instrument">{u.released}</td><td className="measured instrument">{u.refused}</td><td className="measured instrument">{u.bits.toFixed(1)}</td></tr>)}
                  {usage.length === 0 && <tr><td colSpan={4} className="muted">No calls in the last 30 days.</td></tr>}
                </tbody></table></div>
                <p className="small muted">Bits measure how much an answer gives away: a yes or no is one bit. Every kind of question has a limit, listed in the <a href="/contracts">contract catalogue</a>.</p>
              </div>
              <div className="stack">
                <h3>Latest events</h3>
                <div className="table-wrap"><table><thead><tr><th>When</th><th>What happened</th><th>Question</th><th>Under</th><th>Detail</th></tr></thead><tbody>
                  {events.map((e) => <tr key={e.id}><td className="small muted nowrap">{when(e.ts)}</td><td><span className={EVENT_TONE[e.type] ? `chip ${EVENT_TONE[e.type]}` : "chip"}>{EVENT_LABEL[e.type] ?? e.type}</span>{EVENT_LABEL[e.type] ? <><br /><span className="measured small muted">{e.type}</span></> : null}</td><td>{e.operation ? <>{opTitle(e.operation)}<br /><span className="measured small muted">{e.operation}</span></> : ""}</td><td>{e.grant_id ? <code className="instrument">{e.grant_id}</code> : ""}</td><td className="small muted">{e.type === "operation.released" ? <>{e.detail.bits} bits, {e.detail.channel}, receipt <span className="measured instrument">{e.id}</span></> : e.detail.code ? <><span className="measured">{e.detail.code}</span>{e.detail.channel ? `, ${e.detail.channel}` : ""}</> : e.detail.reason ?? ""}</td></tr>)}
                  {events.length === 0 && <tr><td colSpan={5} className="muted">No activity yet.</td></tr>}
                </tbody></table></div>
              </div>
              <div className="stack s">
                <h3>Check that nothing was changed</h3>
                <p className="small muted">Relay re-reads the whole chain of this app&apos;s log and tells you whether every entry is still intact.</p>
                <ActionForm action={verifyLogAction} submit="Check this app's own log" hidden={hidden} result="verify" small />
              </div>
              <p className="small muted">Results released to a person&apos;s grant are sealed in that person&apos;s own log, which they can read on their receipts page.</p>
            </section>
          )}

          {tab === "branding" && personal && (
            <section className="stack l" aria-labelledby="branding">
              <div className="c-head">
                <h2 id="branding">Your branding on the approval window</h2>
                <p className="muted">Show your own logo in place of Relay&apos;s, so the window feels like part of your product. Custom branding is part of the paid plans; billing is not built yet, so it is switched on for every app for now.</p>
              </div>
              <Branding appId={app.id} appName={app.name} initial={{ logo: branding.logo ?? null, hide_relay: !!branding.hide_relay, source: branding.source ?? null }} />
            </section>
          )}

          {tab === "settings" && (
            <section className="stack xl" aria-labelledby="settings">
              <div className="c-head">
                <h2 id="settings">Settings</h2>
                <p className="muted">The technical connection between your {personal ? "product" : "systems"} and Relay. Your developer needs these once, when building Relay in.</p>
              </div>
              {personal && (
                <div className="stack">
                  <h3>Web addresses that may open the approval window</h3>
                  <p className="small muted">List the addresses of your own website or app. The approval window refuses to open anywhere else, so nobody can show it in your name. Developers call these origins.</p>
                  <ActionForm action={saveOriginsAction} submit="Save addresses" hidden={hidden} small>
                    <label className="field"><span>Addresses, separated by spaces</span><input type="text" name="origins" defaultValue={app.origins.join(" ")} placeholder="https://app.example.com" /></label>
                  </ActionForm>
                </div>
              )}
              <div className="stack">
                <h3>API key</h3>
                <p className="small muted">The password your server uses to talk to Relay. Keep it on your server and never put it in a web page.</p>
                <p><code>{app.key_prefix}…</code> (shown in full only when created or rotated)</p>
                <p className="small muted">Replace it if it may have leaked. The old key stops working at once, so your server needs the new one straight away.</p>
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
