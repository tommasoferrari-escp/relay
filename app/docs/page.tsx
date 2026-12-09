import { presetCards, presetToolCount } from "@/lib/sources/presets";
import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "@/app/components/Site";
import { CATEGORIES, CONDITION_OPS } from "@/lib/config";
import { CONTRACTS } from "@/lib/contracts";
import "../public-pages.css";

export const metadata: Metadata = {
  title: "Docs",
  description: "Developer documentation for Relay: quickstarts, API reference, configuration shapes, connectors, error codes, limits and self-hosting.",
};

const TOC: [string, string][] = [
  ["quickstart-company", "Start: a company and its agents"],
  ["start", "Personal quickstart"],
  ["concepts", "Terms and secrets"],
  ["api", "API reference"],
  ["sdk", "Browser SDK"],
  ["branding", "Branding"],
  ["mcp", "MCP for agents"],
  ["config", "Configuration"],
  ["connectors", "Connectors"],
  ["errors", "Error codes"],
  ["limits", "Limits"],
  ["self-hosting", "Self-hosting"],
];

// ---------- snippets (String.raw keeps the backslashes of shell line breaks) ----------
const S = {
  linkToken: String.raw`curl -X POST https://YOUR-RELAY/api/v1/link-tokens \
  -H "Authorization: Bearer rk_..." \
  -H "content-type: application/json" \
  -d '{
    "subject": "user-4821",
    "operations": ["find_slots"],
    "origin": "https://app.example.com"
  }'`,
  linkTokenRes: String.raw`{
  "link_token": "rl_...",
  "expires_at": "2026-01-12T10:30:00.000Z",
  "subject_id": "sub_...",
  "connect_url": "https://YOUR-RELAY/connect/rl_..."
}`,
  sdk: String.raw`<script src="https://YOUR-RELAY/sdk/relay.js"></script>
<button id="connect">Connect your calendar</button>
<script>
  document.getElementById("connect").addEventListener("click", async () => {
    // A promise is fine: the window opens at once, inside the click.
    const linkToken = fetch("/your-backend/relay-link", { method: "POST" })
      .then((r) => r.json())
      .then((j) => j.link_token);

    const outcome = await Relay.open({ linkToken });
    if (outcome.status === "granted") {
      // Send the grant id to your server and store it with your user.
      await fetch("/your-backend/relay-grant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ grant_id: outcome.grant_id }),
      });
    }
    // outcome.status is "granted", "declined" or "closed"
  });
</script>`,
  run: String.raw`curl -X POST https://YOUR-RELAY/api/v1/operations/find_slots \
  -H "Authorization: Bearer rk_..." \
  -H "content-type: application/json" \
  -d '{
    "grant_id": "gr_...",
    "input": { "date_from": "2026-01-12", "window_days": 7, "slot_minutes": 60 }
  }'`,
  runRes: String.raw`{
  "result": {
    "slots": [
      { "start": "2026-01-12T13:00:00.000Z", "end": "2026-01-12T14:00:00.000Z" },
      { "start": "2026-01-13T07:00:00.000Z", "end": "2026-01-13T08:00:00.000Z" },
      { "start": "2026-01-14T09:00:00.000Z", "end": "2026-01-14T10:00:00.000Z" }
    ]
  },
  "receipt_id": "ev_...",
  "cached": false,
  "contract": { "operation": "find_slots", "version": "1.0.0", "hash": "..." },
  "budget": { "bits_left": 120.59, "calls_left": 11, "resets_at": "2026-02-11T10:02:11.000Z" }
}`,
  receipt: String.raw`curl https://YOUR-RELAY/api/v1/receipts/ev_... \
  -H "Authorization: Bearer rk_..."`,
  receiptRes: String.raw`{
  "id": "ev_...",
  "at": "2026-01-12T10:02:15.000Z",
  "grant_id": "gr_...",
  "operation": "find_slots",
  "contract": { "operation": "find_slots", "version": "1.0.0", "hash": "..." },
  "output_hash": "<sha-256 of the released result>",
  "bits": 19.41,
  "log": { "position": 3, "hash": "...", "previous": "..." }
}`,
  revoke: String.raw`curl -X DELETE https://YOUR-RELAY/api/v1/grants/gr_... \
  -H "Authorization: Bearer rk_..."`,
  putConfig: String.raw`curl -X PUT https://YOUR-RELAY/api/v1/config \
  -H "Authorization: Bearer rk_..." \
  -H "content-type: application/json" \
  -d @relay-config.json`,
  check: String.raw`curl -X POST https://YOUR-RELAY/api/v1/operations/check \
  -H "Authorization: Bearer rk_..." \
  -H "content-type: application/json" \
  -d '{
    "grant_id": "gr_...",
    "input": { "check": "order-refundable", "params": { "order_id": "NW-1001" } }
  }'`,
  checkRes: String.raw`{
  "result": { "answer": true, "reason": "ok" },
  "receipt_id": "ev_...",
  "cached": false,
  "contract": { "operation": "check", "version": "1.0.0", "hash": "..." },
  "budget": { "bits_left": 19997.67, "calls_left": 4999, "resets_at": "..." }
}`,
  agentToken: String.raw`curl -X POST https://YOUR-RELAY/api/v1/grants/gr_.../agent-token \
  -H "Authorization: Bearer rk_..."`,
  agentTokenRes: String.raw`{ "agent_token": "rg_...", "mcp_url": "https://YOUR-RELAY/api/mcp/agt_..." }`,
  claude: String.raw`claude mcp add --transport http relay-support-agent https://YOUR-RELAY/api/mcp/agt_... \
  --header "Authorization: Bearer rg_..."`,
  mcpCall: String.raw`curl -X POST https://YOUR-RELAY/api/mcp/agt_... \
  -H "Authorization: Bearer rg_..." \
  -H "content-type: application/json" \
  -d '{
    "jsonrpc": "2.0", "id": 1, "method": "tools/call",
    "params": {
      "name": "check",
      "arguments": { "check": "order-refundable", "params": { "order_id": "NW-1001" } }
    }
  }'`,
  mcpRes: String.raw`{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [{ "type": "text", "text": "{\"answer\":true,\"reason\":\"ok\"}" }],
    "structuredContent": { "answer": true, "reason": "ok" },
    "isError": false,
    "_meta": { "receipt_id": "ev_...", "cached": false, "budget": { "bits_left": 19997.67, "calls_left": 4999, "resets_at": "..." } }
  }
}`,
  error: String.raw`{ "error": { "code": "grant_revoked", "message": "This grant was revoked" } }`,
  grantRes: String.raw`{
  "id": "gr_...",
  "kind": "person",
  "status": "active",
  "operations": ["find_slots"],
  "scope": { "candidate_sets": [], "aggregates": [], "profiles": [], "checks": [] },
  "expires_at": "2026-02-11T10:02:11.000Z",
  "budget": { "find_slots": { "bits_left": 120.59, "calls_left": 11, "resets_at": "..." } }
}`,
  configRes: String.raw`{
  "config": {
    "candidate_sets": {
      "weekend-trips": { "hash": "<16 hex characters>", "definition": { "title": "...", "items": [ ... ] } }
    }
  }
}`,
  contractsRes: String.raw`{ "contracts": [ { "operation": "find_slots", "version": "1.0.0", "title": "...", "input": { ... }, "output": { ... }, "disclosure": { ... }, "hash": "..." }, ... ] }`,
  healthRes: String.raw`{ "ok": true, "apps": 5, "ai": "rules", "google_calendar": false, "outlook_calendar": false, "bank_accounts": false, "github": false }`,
  connectState: String.raw`{
  "app": { "name": "Luma Tutoring", "logo": null, "hide_relay": false },
  "origin": "https://app.example.com",
  "return_url": null,
  "expires_at": "...",
  "operations": [ { "operation": "find_slots", "title": "Find options", "gets": "...", "never_sees": "...", "source": "calendar", "compute": "rules" } ],
  "scope": { "candidate_sets": [], "aggregates": [], "profiles": [] },
  "needed": [ { "kind": "calendar", "connected": [ { "id": "con_...", "kind": "calendar_sample", "label": "Sample calendar", "added_at": "..." } ] } ],
  "google_calendar": false,
  "live": { "microsoft": false, "bank": false, "github": false, "stripe": false }
}`,
  addSource: String.raw`{ "kind": "calendar_ics", "name": "work.ics", "text": "BEGIN:VCALENDAR...", "timezone": "Europe/Berlin" }
{ "kind": "calendar_feed", "url": "https://calendar.google.com/calendar/ical/.../basic.ics", "timezone": "Europe/Berlin" }
{ "kind": "calendar_sample", "timezone": "Europe/Berlin" }
{ "kind": "document", "name": "notes.txt", "text": "..." }
{ "kind": "documents_sample" }
{ "kind": "bank_csv", "name": "export.csv", "text": "Date;Amount;Description\n..." }
{ "kind": "transactions_sample" }`,
  approve: String.raw`{ "days": 30, "timezone": "Europe/Berlin", "facts": { "traveller": { "diet": "vegetarian" } } }`,
  approveRes: String.raw`{ "grant_id": "gr_...", "expires_at": "...", "origin": "https://app.example.com", "return_url": null, "receipt_url": "https://YOUR-RELAY/r/rr_..." }`,
  proposeRes: String.raw`{ "profiles": { "traveller": { "facts": { "diet": "vegetarian", "budget": null }, "engine": "rules" } } }`,
  candidateSet: String.raw`{
  "candidate_sets": {
    "weekend-trips": {
      "title": "Weekend trips this autumn",
      "items": [
        { "id": "dolomites-hut", "label": "Hut-to-hut hike in the Dolomites", "description": "Three days of mountain trails and alpine huts. Train to Bolzano." },
        { "id": "lisbon-food", "label": "Lisbon food weekend", "description": "Markets, seafood restaurants and pastry tours in the old town." },
        { "id": "elbe-cycling", "label": "Cycling the Elbe valley", "description": "Two easy days by bike from Dresden with vineyard stops." }
      ]
    }
  }
}`,
  rankCall: String.raw`// input
{ "candidate_set": "weekend-trips", "top_k": 2 }
// result
{ "ranking": ["dolomites-hut", "elbe-cycling"] }`,
  checkSql: String.raw`{
  "checks": {
    "order-refundable": {
      "title": "Is this order refundable?",
      "connector": "con_...",
      "query": "select status, total, delivered_at, final_sale, country from orders where order_id = $1 and customer_id = $2",
      "params": {
        "order_id": { "pattern": "NW-[0-9]{4}" },
        "customer_id": { "pattern": "C-[0-9]{1,8}" }
      },
      "conditions": [
        { "field": "status",       "op": "eq",          "value": "delivered",        "fail": "not_delivered_yet" },
        { "field": "total",        "op": "lte",         "value": 1500,               "fail": "needs_second_check" },
        { "field": "country",      "op": "in",          "value": ["DE", "FR", "IT"], "fail": "country_not_covered" },
        { "field": "final_sale",   "op": "is_false",                                 "fail": "final_sale_item" },
        { "field": "delivered_at", "op": "within_days", "value": 30,                 "fail": "outside_30_day_window" }
      ]
    }
  }
}`,
  checkRest: String.raw`{
  "checks": {
    "subscription-active": {
      "title": "Is this subscription active?",
      "connector": "con_...",
      "path": "/subscriptions/{subscription_id}",
      "params": { "subscription_id": { "pattern": "sub-[a-z0-9]{6,20}" } },
      "conditions": [
        { "field": "state", "op": "eq", "value": "active", "fail": "not_active" },
        { "field": "billing.overdue", "op": "is_false", "fail": "payment_overdue" }
      ]
    }
  }
}`,
  lookupCall: String.raw`// input: the lookup and its parameters. There is no way to name a field.
{ "lookup": "order-status", "params": { "order_id": "NW-1001" } }
// result: always the registered fields. A value that does not fit its type is null.
{ "found": true, "fields": { "delivery_date": "2026-11-30", "status": "delivered" } }`,
  lookupDef: String.raw`"lookups": {
  "order-status": {
    "title": "Order status and delivery date",
    "connector": "sample",
    "query": "select status, delivered_at from demo_orders where order_id = $1",
    "params": { "order_id": { "pattern": "NW-[0-9]{4}" } },
    "fields": {
      "status": { "from": "status", "type": "enum", "values": ["processing", "shipped", "delivered", "returned"] },
      "delivery_date": { "from": "delivered_at", "type": "date" }
    }
  }
}`,
  checkCall: String.raw`// input
{ "check": "order-refundable", "params": { "order_id": "NW-1001", "customer_id": "C-204" } }
// result when every condition passes
{ "answer": true, "reason": "ok" }
// result when a condition fails: the fail code of the first one that failed
{ "answer": false, "reason": "outside_30_day_window" }
// result when no record was found
{ "answer": false, "reason": "not_found" }`,
  personalTotal: String.raw`{
  "aggregates": {
    "groceries": {
      "title": "Groceries per month",
      "kind": "personal",
      "direction": "spend",
      "category": "groceries",
      "months": 3,
      "metric": "monthly_average",
      "buckets": [150, 250, 350, 500]
    }
  }
}`,
  totalCall: String.raw`// input
{ "aggregate": "groceries" }
// result: the value is at least 250 and below 350
{ "bucket": 2, "from": 250, "to": 350 }
// lowest range: below 150
{ "bucket": 0, "from": null, "to": 150 }
// highest range: 500 or more
{ "bucket": 4, "from": 500, "to": null }`,
  companyTotal: String.raw`{
  "aggregates": {
    "at-risk-customers": {
      "title": "Customers at high churn risk",
      "kind": "company",
      "connector": "sample",
      "query": "select count(*)::int as n from demo_customers where churn_risk = 'high'",
      "buckets": [25, 50, 100],
      "min_group": 10
    }
  }
}`,
  companyTotalCall: String.raw`// result when the number is 36
{ "bucket": 1, "from": 25, "to": 50 }
// result when the number is below min_group: too few to show
{ "bucket": -1, "from": null, "to": null }`,
  profileForm: String.raw`{
  "profiles": {
    "traveller": {
      "title": "Your travel basics",
      "attributes": [
        {
          "key": "diet",
          "label": "Diet",
          "options": [
            { "id": "none", "label": "No restrictions" },
            { "id": "vegetarian", "label": "Vegetarian", "hints": ["veggie"] },
            { "id": "vegan", "label": "Vegan" }
          ]
        },
        {
          "key": "budget",
          "label": "Usual budget",
          "options": [
            { "id": "low", "label": "Budget", "hints": ["hostel", "cheap"] },
            { "id": "mid", "label": "Mid-range" },
            { "id": "high", "label": "Premium", "hints": ["luxury", "five-star"] }
          ]
        }
      ]
    }
  }
}`,
  profileCall: String.raw`// input
{ "profile": "traveller" }
// result: the person ticked diet and left budget unticked
{ "facts": { "diet": "vegetarian" } }`,
  linkScoped: String.raw`{
  "subject": "user-4821",
  "operations": ["rank_options", "aggregate", "profile"],
  "origin": "https://app.example.com",
  "candidate_sets": ["weekend-trips"],
  "aggregates": ["groceries"],
  "profiles": ["traveller"],
  "return_url": "https://app.example.com/settings/relay"
}`,
  local: String.raw`npm install
cp .env.example .env.local     # optional: every value has a development default
npm run dev                    # http://localhost:3210
npm test                       # all tests, on an in-memory database
npm run redteam                # only the attack tests in tests/attacks
npm run typecheck`,
};

const OP_HELP: Record<string, string> = {
  eq: "Equals value. Different types compare as text.",
  ne: "Does not equal value.",
  gt: "As a number, greater than value.",
  gte: "As a number, greater than or equal to value.",
  lt: "As a number, less than value.",
  lte: "As a number, less than or equal to value.",
  in: "One of the entries of value, a list. Compared as text.",
  not_in: "None of the entries of value, a list.",
  is_true: "true, \"true\" or 1. No value.",
  is_false: "false, \"false\", 0, null or missing. No value.",
  exists: "Present, and not null or empty text. No value.",
  within_days: "A time (milliseconds, ISO date or database timestamp) at most value days ago.",
  older_than_days: "A time more than value days ago.",
};

const ERRORS: { group: string; rows: [string, string, string][] }[] = [
  {
    group: "Requests and auth",
    rows: [
      ["unauthorized", "401", "API key or agent token missing, unknown or revoked."],
      ["invalid_json", "400", "Body is not a JSON object."],
      ["too_large", "400", "Body, uploaded file or fetched response is too large."],
      ["internal_error", "500", "Unexpected failure inside Relay. No detail returned."],
      ["unknown_operation", "404", "No operation with that name."],
      ["wrong_mode", "400", "Operation, link or definition does not fit the app's mode."],
      ["receipt_not_found", "404", "No released operation with that receipt ID for this app."],
    ],
  },
  {
    group: "Grants and budgets",
    rows: [
      ["grant_not_found", "404", "Does not exist, or belongs to another app. Same answer for both."],
      ["grant_revoked", "403", "Ended by the person, the app or the console."],
      ["grant_expired", "403", "Past its end date."],
      ["grant_inactive", "403", "Agent token requested for a revoked or expired grant."],
      ["operation_not_granted", "403", "The grant does not cover that operation."],
      ["not_in_grant", "403", "The definition exists; this grant does not cover it."],
      ["definition_changed", "403", "The definition changed after the grant was created."],
      ["over_contract_limit", "403", "One answer could reveal more than the contract allows."],
      ["budget_exhausted", "429", "30-day budget or call count used up. Carries bits_left, calls_left and resets_at."],
    ],
  },
  {
    group: "Running an operation",
    rows: [
      ["invalid_input", "400", "Input does not match the contract's input schema. The message names the field."],
      ["invalid_timezone", "400", "find_slots: unknown time zone."],
      ["invalid_date", "400", "find_slots: date_from is not a real date."],
      ["window_out_of_range", "400", "find_slots: date_from is before today or more than 60 days ahead."],
      ["invalid_params", "400", "check: parameters are not exactly the registered ones, or a value does not match its pattern."],
      ["unknown_candidate_set", "404", "rank_options: candidate set not registered."],
      ["unknown_aggregate", "404", "aggregate: total not registered."],
      ["unknown_profile", "404", "profile: form not registered."],
      ["unknown_check", "404", "check: check not registered."],
      ["unknown_lookup", "404", "lookup: lookup not registered."],
      ["fields_off", "403", "lookup: the company has not switched on field lookups, or switched them off."],
      ["no_source", "409", "The person has not connected the kind of source needed."],
      ["source_unavailable", "400 or 502", "A live source could not be read: access to a calendar, bank or Stripe account ended, or the company database, API or MCP server failed."],
      ["feed_unreachable", "400", "A live calendar address could not be read or returned no calendar."],
      ["connector_missing", "409", "The connector named in the definition no longer exists."],
      ["connector_mismatch", "400", "The definition does not fit the connector: a query with a REST connector, a path outside what a Stripe, HubSpot or listed-tool connector reads, or a tool the MCP server does not know."],
      ["compute_failed", "502", "Unexpected failure. Nothing was released."],
      ["release_blocked", "502", "The result failed the release check. Nothing was released."],
    ],
  },
  {
    group: "Link tokens and configuration",
    rows: [
      ["invalid_operations", "400", "The operation list is empty or names an operation the mode does not allow. Also for agents."],
      ["invalid_origin", "400", "origin is not a web address."],
      ["origin_not_registered", "403", "origin is not a registered origin of the app."],
      ["invalid_return_url", "400", "return_url is not a web address, is on another origin, or exceeds 500 characters."],
      ["invalid_subject", "400", "subject is empty or longer than 120 characters."],
      ["missing_scope", "400", "A list of IDs is missing: 1 to 5 per link token. For an agent: no checks or totals are registered."],
      ["unknown_id", "400", "An ID in the scope list is not registered for this app."],
      ["invalid_config", "400", "A definition is not valid. The message says which and why."],
    ],
  },
  {
    group: "Approval window and receipts",
    rows: [
      ["link_not_found", "404", "The link token is not valid."],
      ["link_used", "403", "Already approved or declined."],
      ["link_expired", "403", "Older than 30 minutes."],
      ["missing_source", "400", "Approval sent before a needed source was connected."],
      ["too_many_sources", "400", "The person already has 12 sources."],
      ["unknown_source", "400", "Source kind not supported."],
      ["source_not_found", "404", "The source to remove is not connected."],
      ["not_a_calendar", "400", "The upload is not an .ics calendar."],
      ["empty_file / not_text", "400", "The uploaded document is empty or not a text file."],
      ["not_a_bank_export", "400", "No date and amount columns, or no transactions, in the CSV."],
      ["invalid_url / blocked_host", "400", "Address is not https, carries credentials, points to a private network, or is not an allowed calendar provider."],
      ["google_not_configured", "400", "The deployment has no Google credentials."],
      ["google_failed / invalid_state", "400", "Google sign-in did not complete, or the attempt is older than 15 minutes."],
      ["not_configured / unknown_source", "400", "The deployment has no credentials for that source, or the app does not offer it."],
      ["microsoft_failed / bank_failed / github_failed", "400", "The sign-in at the provider did not complete."],
      ["unknown_country / unknown_bank", "400", "The bank is not on the list for that country."],
      ["stripe_key_too_broad / invalid_stripe_key / stripe_key_permission / stripe_test_key", "400", "The Stripe key is a secret key, is not a restricted key, cannot read Balance, or is a test key where those are not accepted."],
      ["not_found", "404", "Receipts page: the receipts link is not valid."],
    ],
  },
];


function Code({ children }: { children: string }) {
  return <pre><code>{children}</code></pre>;
}

/** A fold: a short summary, and the rarely needed detail behind it. */
function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="fold">
      <summary>{title}</summary>
      <div className="flow">{children}</div>
    </details>
  );
}

function Ep({ method, path, summary, request, response, errors, children }: { method: string; path: string; summary: string; request?: string; response?: string; errors?: string; children?: React.ReactNode }) {
  return (
    <div className="ep flow">
      <h4><span className="chip">{method}</span><code>{path}</code></h4>
      <p>{summary}</p>
      {errors ? <p className="small muted">Errors: {errors}</p> : null}
      {children}
      {request ? (<><p className="label">Request body</p><Code>{request}</Code></>) : null}
      {response ? (<><p className="label">Response</p><Code>{response}</Code></>) : null}
    </div>
  );
}

export default function DocsPage() {
  const contracts = Object.values(CONTRACTS);
  return (
    <Site active="/docs">
      <header className="page-head">
        <h1>Developer docs</h1>
        <p className="lede">Relay sits between a company&apos;s tools and its AI agents. Agents get checked answers, never the records.</p>
        <p className="small muted">
          In snippets, <code>https://YOUR-RELAY</code> is your Relay deployment and <code>rk_...</code> is your app's API key.
        </p>
      </header>

      <div className="read-layout">
        <nav className="toc" aria-label="On this page">
          <p className="label">On this page</p>
          <ol>
            {TOC.map(([id, label]) => <li key={id}><a href={`#${id}`}>{label}</a></li>)}
          </ol>
        </nav>

        <div className="read">
          {/* ---------- quickstart company ---------- */}
          <section className="flow" id="quickstart-company">
            <h2>Start here: a company and its agents</h2>
            <p className="lede">Connect your tools once, then decide which questions each AI agent may ask.</p>

            <ol className="numbered procedure">
              <li className="flow">
                <h3>Create a company app</h3>
                <p>In <Link href="/console">the console</Link>, choose "Your company decides". Copy the API key.</p>
              </li>
              <li className="flow">
                <h3>Connect your data</h3>
                <p>Sources tab: add a database, an API, an MCP server or a <a href="#connectors">tool from the list</a>. Or skip this and use the built-in <code>sample</code> connector.</p>
              </li>
              <li className="flow">
                <h3>Register checks and totals</h3>
                <p>Questions tab: paste the <a href="#config">definitions</a> or load the example, then "Save questions". Or send them from your server.</p>
                <Code>{S.putConfig}</Code>
              </li>
              <li className="flow">
                <h3>Add an agent</h3>
                <p>AI tools tab: a name, the questions it may ask, and 1 to 365 days (default 90), then "Add AI tool".</p>
                <p className="small muted">Nothing is ticked for you. Each question is pinned by hash; if you change one, save the agent's questions again.</p>
              </li>
              <li className="flow">
                <h3>Connect the agent</h3>
                <p>The console shows the agent's own address and a token once, with set-up steps to copy.</p>
                <p className="label">Add it to Claude Code</p>
                <Code>{S.claude}</Code>
              </li>
              <li className="flow">
                <h3>Ask as the agent</h3>
                <Code>{S.mcpCall}</Code>
                <Code>{S.mcpRes}</Code>
              </li>
              <li className="flow">
                <h3>Read the log</h3>
                <p>Activity tab: which agent asked which question, and what was released or refused.</p>
              </li>
            </ol>
            <p className="small muted">Add up to 10 agents the same way. An agent cannot read the records. "Remove" stops it and its token.</p>
            <Fold title="How agents and their limits work">
              <ul>
                <li>The limit is counted per agent. New questions, a new token, or removing and adding it again do not reset it.</li>
                <li>The same name is the same agent. A removed agent keeps its place for 30 days.</li>
                <li>A token works at its own agent's address and at <code>/api/mcp</code>. At another agent's address it is refused.</li>
                <li>Changing an agent's questions keeps its address and token.</li>
                <li>Agents are managed in the console. There is no REST route to add one yet.</li>
              </ul>
            </Fold>
          </section>

          {/* ---------- the personal-mode quickstart ---------- */}
          <section className="flow" id="start">
            <h2>Personal quickstart</h2>
            <p className="lede">A person approves your app in a window. No account? Try the <Link href="/playground">playground</Link>.</p>

            <ol className="numbered procedure" id="quickstart-personal">
              <li className="flow">
                <h3>Create an app, copy its key</h3>
                <p>
                  In <Link href="/console">the console</Link>, choose "People approve", then add your site's address under Settings. Sign-up needs an email, a password of 10 or
                  more characters and a sign-up code (<code>relay-dev</code> locally).
                </p>
              </li>
              <li className="flow">
                <h3>Create a link token</h3>
                <p>On your server. <code>subject</code> is your own opaque ID for the person.</p>
                <Code>{S.linkToken}</Code>
              </li>
              <li className="flow">
                <h3>Open the approval window</h3>
                <p>On your page. The person connects a source, picks 1, 7, 30 or 90 days, and approves.</p>
                <Code>{S.sdk}</Code>
              </li>
              <li className="flow">
                <h3>Ask the question</h3>
                <p>On your server, with the grant ID.</p>
                <Code>{S.run}</Code>
                <Code>{S.runRes}</Code>
              </li>
            </ol>

            <Fold title="Receipts and ending access">
              <p>After approving, the person gets a private receipts link. It lists every answer and lets them end access and remove sources. Your app never receives that link.</p>
              <p className="label">Fetch the receipt of an answer</p>
              <Code>{S.receipt}</Code>
              <p className="label">End a grant</p>
              <Code>{S.revoke}</Code>
              <p className="small muted">Afterwards every operation under the grant returns <code>grant_revoked</code>.</p>
            </Fold>
            <p className="small muted">
              <code>find_slots</code> needs nothing registered. <code>rank_options</code>, <code>aggregate</code> and <code>profile</code> need{" "}
              <a href="#config">definitions</a> first, named in the link token.
            </p>
          </section>

          {/* ---------- concepts ---------- */}
          <section className="flow" id="concepts">
            <h2>Terms and secrets</h2>
            <dl className="terms">
              <div><dt>App</dt><dd>A company&apos;s setup in Relay, or a product that asks people. One API key, one mode: company or personal.</dd></div>
              <div><dt>Operation</dt><dd>One of six fixed kinds of question. The console calls it a question.</dd></div>
              <div><dt>Contract</dt><dd>An operation's public rules: input, output, limits. See <Link href="/contracts">Contracts</Link>.</dd></div>
              <div><dt>Definition</dt><dd>What you register in advance: a candidate set, check, total or profile form.</dd></div>
              <div><dt>Grant</dt><dd>Permission to run named operations: a person's approval, or what a company allows one agent.</dd></div>
              <div><dt>Budget</dt><dd>How much a grant may learn per operation in 30 days, in bits.</dd></div>
              <div><dt>Receipt</dt><dd>The log entry of one released answer. Every result carries its ID.</dd></div>
            </dl>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Secret</th><th>Prefix</th><th>Held by</th><th>What it can do</th></tr></thead>
                <tbody>
                  <tr><td>API key</td><td><code>rk_</code></td><td>Your server only</td><td>Everything in the app API.</td></tr>
                  <tr><td>Link token</td><td><code>rl_</code></td><td>Your page, then the approval window</td><td>Open one approval. 30 minutes, one use.</td></tr>
                  <tr><td>Grant ID</td><td><code>gr_</code></td><td>Your server</td><td>Nothing without your API key.</td></tr>
                  <tr><td>Agent token</td><td><code>rg_</code></td><td>One AI agent</td><td>Call one grant's operations over MCP.</td></tr>
                  <tr><td>Receipts link</td><td><code>rr_</code></td><td>The person</td><td>See receipts, end access, remove sources.</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* ---------- API ---------- */}
          <section className="flow" id="api">
            <h2>API reference</h2>
            <p>JSON in, JSON out. Every failure has this shape, with a matching HTTP status and <a href="#errors">error code</a>.</p>
            <Code>{S.error}</Code>

            <h3 id="operations">Endpoints</h3>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Endpoint</th><th>Auth</th><th>What it does</th></tr></thead>
                <tbody>
                  <tr><td><code>POST /api/v1/link-tokens</code></td><td>API key</td><td>Start one approval for one person.</td></tr>
                  <tr><td><code>POST /api/v1/operations/{"{name}"}</code></td><td>API key</td><td>Run one operation under a grant.</td></tr>
                  <tr><td><code>GET /api/v1/grants/{"{id}"}</code></td><td>API key</td><td>Status, scope and budget left.</td></tr>
                  <tr><td><code>DELETE /api/v1/grants/{"{id}"}</code></td><td>API key</td><td>End a grant and its agent token.</td></tr>
                  <tr><td><code>POST /api/v1/grants/{"{id}"}/agent-token</code></td><td>API key</td><td>Issue the token an agent uses.</td></tr>
                  <tr><td><code>GET /api/v1/receipts/{"{id}"}</code></td><td>API key</td><td>Receipt of one released result.</td></tr>
                  <tr><td><code>GET /api/v1/config</code></td><td>API key</td><td>Read the definitions and their hashes.</td></tr>
                  <tr><td><code>PUT /api/v1/config</code></td><td>API key</td><td>Replace the whole configuration.</td></tr>
                  <tr><td><code>GET /api/v1/contracts</code></td><td>None</td><td>The contract catalogue, with hashes.</td></tr>
                  <tr><td><code>GET /api/health</code></td><td>None</td><td>Liveness check.</td></tr>
                  <tr><td><code>POST /api/mcp</code></td><td>Agent token</td><td>The <a href="#mcp">MCP server</a>.</td></tr>
                  <tr><td><code>POST /api/mcp/{"{agent id}"}</code></td><td>That agent's token</td><td>One company agent's own address.</td></tr>
                </tbody>
              </table>
            </div>
            <p className="small muted">
              API key: <code>Authorization: Bearer rk_...</code>, from your server. Accounts, apps, connectors, agents and branding are managed in the console only.
            </p>

            <Fold title="Parameters, bodies and errors">
              <p className="small muted">
                An empty body is read as <code>{"{}"}</code>. Responses carry <code>cache-control: no-store</code>. A missing or unknown key gives <code>401 unauthorized</code>.
              </p>
              <Ep method="POST" path="/api/v1/link-tokens" summary="Personal-mode apps only. Status 201."
                errors="wrong_mode, invalid_operations, invalid_origin, origin_not_registered, missing_scope, unknown_id, invalid_return_url, invalid_subject"
                request={S.linkScoped} response={S.linkTokenRes}>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Field</th><th>Rule</th></tr></thead>
                    <tbody>
                      <tr><td><code>subject</code></td><td>Required. Your ID for the person, 1 to 120 characters, stored as sent: use an opaque ID. Same subject, same person.</td></tr>
                      <tr><td><code>operations</code></td><td>Required. One or more of <code>find_slots</code>, <code>rank_options</code>, <code>aggregate</code>, <code>profile</code>.</td></tr>
                      <tr><td><code>origin</code></td><td>Required. A registered origin of the app.</td></tr>
                      <tr><td><code>candidate_sets</code>, <code>aggregates</code>, <code>profiles</code></td><td>1 to 5 registered IDs each. Required when the matching operation is listed.</td></tr>
                      <tr><td><code>return_url</code></td><td>Optional. A page on the same origin, up to 500 characters, for the <a href="#sdk">redirect fallback</a>.</td></tr>
                    </tbody>
                  </table>
                </div>
                <p className="small muted">Server only: creating a link token needs your API key.</p>
              </Ep>

              <Ep method="POST" path="/api/v1/operations/{name}" summary="name is find_slots, rank_options, check, aggregate or profile. input must match the contract's input schema."
                errors="unknown_operation, grant_not_found, grant_revoked, grant_expired, operation_not_granted, wrong_mode, invalid_input, the operation's own input errors, over_contract_limit, budget_exhausted, no_source, source_unavailable, feed_unreachable, connector_missing, connector_mismatch, compute_failed, release_blocked"
                request={`{ "grant_id": "gr_...", "input": { ... } }`}>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Field</th><th>Meaning</th></tr></thead>
                    <tbody>
                      <tr><td><code>cached</code></td><td>True for a stored answer. It carries the original receipt ID and uses no budget.</td></tr>
                      <tr><td><code>budget</code></td><td>What is left for this grant and operation in the 30-day period.</td></tr>
                      <tr><td><code>contract</code></td><td>The rules that produced the result: operation, version, hash.</td></tr>
                    </tbody>
                  </table>
                </div>
                <p className="small muted">Response: as in <a href="#start">Start here</a>. Refused requests on your grants are logged; in personal mode the person sees them.</p>
              </Ep>

              <Ep method="GET" path="/api/v1/grants/{id}" summary="kind is person or policy. status is active, revoked or expired." errors="grant_not_found" response={S.grantRes} />

              <Ep method="DELETE" path="/api/v1/grants/{id}" summary="Its agent token stops working too." errors="grant_not_found" response={`{ "id": "gr_...", "status": "revoked" }`} />

              <Ep method="POST" path="/api/v1/grants/{id}/agent-token" summary="Status 201. No body. One token per grant; a new one retires the old. For person and policy grants."
                errors="grant_not_found, grant_inactive" response={S.agentTokenRes} />

              <Ep method="GET" path="/api/v1/receipts/{id}" summary="Only receipts of your own app are returned." errors="receipt_not_found" response={S.receiptRes} />

              <Ep method="GET" path="/api/v1/config" summary="Each definition comes with the hash that grants pin." response={S.configRes} />

              <Ep method="PUT" path="/api/v1/config" summary="Sections you leave out are removed. Body up to 400,000 characters. Responds like GET. A changed definition gets a new hash; grants pinning the old one get definition_changed."
                errors="invalid_config" request={`{ "candidate_sets": { ... }, "checks": { ... }, "aggregates": { ... }, "profiles": { ... } }`} />

              <Ep method="GET" path="/api/v1/contracts" summary="Machine-readable contracts, each with its hash." response={S.contractsRes} />
              <Ep method="GET" path="/api/health" summary="ai is model when a model key is configured and rules otherwise." response={S.healthRes} />
              <Ep method="POST" path="/api/mcp" summary="JSON-RPC 2.0 over HTTP, one message per request. GET /api/mcp answers 405." />
            </Fold>

            <Fold title="Approval window endpoints">
              <p className="small muted">
                Used by Relay's own pages at <code>/connect/{"{link_token}"}</code> and <code>/r/{"{receipt_token}"}</code>, not by you. The token in the path is the
                credential. A link that is no longer usable gives <code>link_not_found</code>, <code>link_used</code> or <code>link_expired</code>.
              </p>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Endpoint</th><th>What it does</th><th>Errors</th></tr></thead>
                  <tbody>
                    <tr><td><code>GET /api/connect/{"{token}"}</code></td><td>All the window shows: app name and branding, operations with contract wording, scoped definitions, sources needed and connected.</td><td></td></tr>
                    <tr><td><code>POST /api/connect/{"{token}"}/sources</code></td><td>Connect a source. Status 201. Body up to 4,200,000 characters, one object per request. <code>timezone</code> falls back to Europe/Berlin.</td><td><code>too_many_sources</code>, <code>unknown_source</code>, <code>too_large</code>, <code>not_a_calendar</code>, <code>feed_unreachable</code>, <code>invalid_url</code>, <code>blocked_host</code>, <code>empty_file</code>, <code>not_text</code>, <code>not_a_bank_export</code></td></tr>
                    <tr><td><code>DELETE /api/connect/{"{token}"}/sources/{"{id}"}</code></td><td>Remove a source. Returns <code>{'{ "ok": true }'}</code>.</td><td><code>source_not_found</code></td></tr>
                    <tr><td><code>POST /api/connect/{"{token}"}/propose</code></td><td>Suggest profile facts from the person's documents, for their review. Nothing goes to the app. <code>engine</code> is <code>ai</code> or <code>rules</code>.</td><td><code>no_source</code></td></tr>
                    <tr><td><code>POST /api/connect/{"{token}"}/approve</code></td><td>Create the grant. Status 201. <code>days</code> is 1, 7, 30 or 90; anything else becomes 30. <code>facts</code> holds the ticked profile facts; unregistered values are dropped. The opening page then gets <code>relay:granted</code> with the grant ID.</td><td><code>missing_source</code></td></tr>
                    <tr><td><code>POST /api/connect/{"{token}"}/deny</code></td><td>Decline. The link is used up and the refusal is logged. Returns <code>origin</code> and <code>return_url</code>.</td><td></td></tr>
                    <tr><td><code>GET /api/oauth/google/start?token={"{link_token}"}</code></td><td>Redirects to Google's sign-in for the free/busy permission only. Needs Google credentials on the deployment.</td><td><code>google_not_configured</code></td></tr>
                    <tr><td><code>GET /api/oauth/google/callback</code></td><td>Auth: the one-time state value from the start step, valid 15 minutes. Stores the encrypted Google refresh token as a calendar source, then returns to the window.</td><td><code>invalid_state</code>, <code>google_failed</code></td></tr>
                    <tr><td><code>GET /api/oauth/{"{provider}"}/start?token={"{link_token}"}</code></td><td>The same for <code>microsoft</code>, <code>bank</code> (with <code>country</code> and <code>bank</code>) and <code>github</code>: redirects to the provider's own sign-in page.</td><td><code>not_configured</code>, <code>unknown_source</code>, <code>unknown_bank</code></td></tr>
                    <tr><td><code>GET /api/oauth/{"{provider}"}/callback</code></td><td>Auth: the one-time state value, valid 15 minutes, from the same browser. Stores the source, then returns to the window.</td><td><code>invalid_state</code>, <code>microsoft_failed</code>, <code>bank_failed</code>, <code>github_failed</code></td></tr>
                    <tr><td><code>GET /api/connect/{"{token}"}/banks?country=DE</code></td><td>The banks a person can pick in one country.</td><td><code>unknown_country</code>, <code>bank_not_configured</code></td></tr>
                    <tr><td><code>POST /api/r/{"{token}"}/revoke</code></td><td>The person ends a grant. Body <code>{'{ "grant_id": "gr_..." }'}</code>, returns <code>{'{ "ok": true }'}</code>.</td><td><code>not_found</code>, <code>grant_not_found</code></td></tr>
                    <tr><td><code>POST /api/r/{"{token}"}/disconnect</code></td><td>The person removes a source. Body <code>{'{ "connection_id": "con_..." }'}</code>, returns <code>{'{ "ok": true }'}</code>.</td><td><code>not_found</code>, <code>source_not_found</code></td></tr>
                  </tbody>
                </table>
              </div>
              <p className="label">Window state</p>
              <Code>{S.connectState}</Code>
              <p className="label">Source bodies, one example per kind</p>
              <Code>{S.addSource}</Code>
              <Code>{`{ "id": "con_...", "kind": "calendar_ics", "label": "work.ics", "added_at": "..." }`}</Code>
              <p className="label">Propose response</p>
              <Code>{S.proposeRes}</Code>
              <p className="label">Approve body and response</p>
              <Code>{S.approve}</Code>
              <Code>{S.approveRes}</Code>
              <p className="small muted">
                Not part of the API: <code>/api/demo/</code> and <code>/api/playground/</code>. They back the demos and the playground, calling the endpoints above with the demo
                apps' own API keys.
              </p>
            </Fold>
          </section>

          {/* ---------- SDK ---------- */}
          <section className="flow" id="sdk">
            <h2>Browser SDK</h2>
            <p>Load <code>/sdk/relay.js</code> from your Relay deployment. One global, <code>Relay</code>. Apache-2.0.</p>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Call or option</th><th>What it does</th></tr></thead>
                <tbody>
                  <tr><td><code>{"Relay.open({ linkToken })"}</code></td><td>Opens the approval window. Returns a promise of the outcome.</td></tr>
                  <tr><td><code>linkToken</code></td><td>Required. A string, or a promise of one.</td></tr>
                  <tr><td><code>{'display: "popup"'}</code></td><td>Always use a pop-up window.</td></tr>
                  <tr><td><code>{'fallback: "redirect"'}</code></td><td>Pop-up blocked? Open as a full page, then return to <code>return_url</code>.</td></tr>
                  <tr><td><code>baseUrl</code></td><td>A Relay deployment other than the script's own.</td></tr>
                  <tr><td><code>Relay.completed()</code></td><td>On the <code>return_url</code> page: returns the outcome, or <code>null</code>.</td></tr>
                </tbody>
              </table>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Page is on</th><th>The window opens as</th></tr></thead>
                <tbody>
                  <tr><td>Relay's own origin</td><td>A dialog in the page. Escape or a click outside closes it.</td></tr>
                  <tr><td>Any other origin</td><td>A pop-up window, 480 by 720.</td></tr>
                </tbody>
              </table>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Outcome</th><th>Meaning</th></tr></thead>
                <tbody>
                  <tr><td><code>{'{ status: "granted", grant_id }'}</code></td><td>Approved. Send the grant ID to your server.</td></tr>
                  <tr><td><code>{'{ status: "declined" }'}</code></td><td>Declined. Nothing was shared.</td></tr>
                  <tr><td><code>{'{ status: "closed" }'}</code></td><td>Closed without a decision.</td></tr>
                  <tr><td>rejects with <code>popup_blocked</code></td><td>The pop-up was blocked and no fallback was set.</td></tr>
                  <tr><td>rejects with <code>linkToken is required</code></td><td>No link token, or the promise gave no string.</td></tr>
                  <tr><td>rejects with your error or <code>link_failed</code></td><td>The <code>linkToken</code> promise rejected.</td></tr>
                </tbody>
              </table>
            </div>
            <Fold title="Pop-ups, redirects and safety">
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Topic</th><th>What to know</th></tr></thead>
                  <tbody>
                    <tr><td>Pop-up blockers</td><td>Call <code>Relay.open</code> directly in a click handler. With a promise, the window opens at once and loads Relay when the token arrives.</td></tr>
                    <tr><td>Redirect fallback</td><td>The person returns to <code>return_url</code> with <code>relay_status</code> and <code>relay_grant</code> in the address. <code>Relay.completed()</code> reads them once and removes them.</td></tr>
                    <tr><td>Check the grant</td><td>Anyone could type a grant ID into that address. Read it with <code>GET /api/v1/grants/{"{id}"}</code> before you store it.</td></tr>
                    <tr><td>Messages</td><td>The SDK trusts only messages from the Relay origin and the window it opened. The window answers only the link token's origin.</td></tr>
                    <tr><td>Framing</td><td>Only Relay's own pages may frame the approval page. The receipts page and the console refuse every frame.</td></tr>
                  </tbody>
                </table>
              </div>
            </Fold>
          </section>

          {/* ---------- branding ---------- */}
          <section className="flow" id="branding">
            <h2>Branding</h2>
            <p>Apps where people approve can show their own logo in the approval window. Set it in the console's Branding tab.</p>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Setting</th><th>How</th></tr></thead>
                <tbody>
                  <tr><td>Upload a logo</td><td>PNG, JPEG, WebP, SVG or ICO, up to 150 KB.</td></tr>
                  <tr><td>Fetch it from your website</td><td>Enter the address. Relay reads the site once and keeps a copy of its icon.</td></tr>
                  <tr><td>Hide "Secured by Relay"</td><td>Tick the box. The line leaves the window.</td></tr>
                </tbody>
              </table>
            </div>
            <p className="small muted">With a logo, the window shows your logo and app name in place of Relay's. There is no API for branding.</p>
          </section>

          {/* ---------- MCP ---------- */}
          <section className="flow" id="mcp">
            <h2>MCP for agents</h2>
            <p><code>POST /api/mcp</code> speaks MCP as JSON-RPC 2.0 over HTTP, with an agent token (<code>rg_...</code>) bound to one grant.</p>
            <p>A company's agent also has its own address, <code>POST /api/mcp/{"{agent id}"}</code>. Only that agent's token works there.</p>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Method</th><th>Result</th></tr></thead>
                <tbody>
                  <tr><td><code>initialize</code></td><td>Server info and the <code>tools</code> capability. Echoes the client's protocol version; default <code>2025-06-18</code>.</td></tr>
                  <tr><td><code>tools/list</code></td><td>One tool per operation in the grant, named after it. Schemas come from the contract.</td></tr>
                  <tr><td><code>tools/call</code></td><td>Runs the operation like the REST API. Result in <code>structuredContent</code> and as JSON text in <code>content</code>.</td></tr>
                  <tr><td><code>ping</code></td><td>An empty result.</td></tr>
                  <tr><td><code>notifications/initialized</code>, <code>notifications/cancelled</code></td><td>Status 202, no body.</td></tr>
                </tbody>
              </table>
            </div>
            <Code>{S.mcpCall}</Code>
            <Code>{S.mcpRes}</Code>
            <Fold title="Failures and rules">
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Case</th><th>What the agent gets</th></tr></thead>
                  <tbody>
                    <tr><td>An operation is refused (for example <code>budget_exhausted</code>)</td><td>A normal tool result with <code>isError: true</code> and the text <code>code: message</code>.</td></tr>
                    <tr><td>Missing, unknown or revoked token, or a token at another agent's address</td><td>HTTP 401 and JSON-RPC error <code>-32001</code>.</td></tr>
                    <tr><td>A tool name that is not in the grant</td><td>JSON-RPC error <code>-32602</code>.</td></tr>
                    <tr><td>Unknown method</td><td>JSON-RPC error <code>-32601</code>.</td></tr>
                    <tr><td>Body is not JSON, or is a batch</td><td>HTTP 400 with <code>-32700</code> or <code>-32600</code>.</td></tr>
                  </tbody>
                </table>
              </div>
              <ul>
                <li>Stateless. One message per request; batches are refused.</li>
                <li>Only agent tokens are accepted. API keys are not. OAuth sign-in for MCP is not built.</li>
                <li>A tool's description is the contract's summary plus what this grant allows.</li>
                <li><code>_meta</code> of a result carries <code>receipt_id</code>, <code>cached</code> and <code>budget</code>.</li>
              </ul>
            </Fold>
          </section>

          {/* ---------- config ---------- */}
          <section className="flow" id="config">
            <h2>Configuration</h2>
            <p>Five sections, each mapping an ID to a definition. Register them in the console or with <code>PUT /api/v1/config</code>.</p>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Section</th><th>Operation</th><th>Mode</th><th>Size</th></tr></thead>
                <tbody>
                  <tr><td><a href="#config-candidate-set"><code>candidate_sets</code></a></td><td><code>rank_options</code></td><td>Personal</td><td>3 to 20 items</td></tr>
                  <tr><td><a href="#config-check"><code>checks</code></a></td><td><code>check</code></td><td>Company</td><td>1 to 15 conditions, up to 4 parameters</td></tr>
                  <tr><td><a href="#config-personal-total"><code>aggregates</code></a></td><td><code>aggregate</code></td><td>Personal or <a href="#config-company-total">company</a></td><td>2 to 7 boundaries</td></tr>
                  <tr><td><a href="#config-profile"><code>profiles</code></a></td><td><code>profile</code></td><td>Personal</td><td>1 to 8 attributes, 2 to 12 options each</td></tr>
                  <tr><td><a href="#config-lookup"><code>lookups</code></a></td><td><code>lookup</code></td><td>Company, off by default</td><td>1 to 5 fields, up to 4 parameters</td></tr>
                </tbody>
              </table>
            </div>
            <p className="small muted">
              Up to 30 entries per section. IDs: lowercase letters, digits, <code>-</code> and <code>_</code>, up to 40 characters. <code>title</code>: up to 80 characters,
              defaults to the ID. Grants pin each definition by hash, so a changed definition needs a new approval.
            </p>
            <p className="small muted">
              One more key, <code>sources</code>, is a list of extra live sources a personal app offers in the approval window: <code>"stripe"</code>, <code>"github"</code> or both. See <a href="#connectors">Connectors</a>.
            </p>

            <h3 id="config-candidate-set">Candidate set</h3>
            <p>The options <code>rank_options</code> orders. The person sees the labels in the approval window.</p>
            <Code>{S.rankCall}</Code>
            <Fold title="Definition and fields">
              <Code>{S.candidateSet}</Code>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Field</th><th>Rule</th></tr></thead>
                  <tbody>
                    <tr><td><code>items</code></td><td>3 to 20.</td></tr>
                    <tr><td><code>id</code></td><td>Unique within the set.</td></tr>
                    <tr><td><code>label</code></td><td>Up to 80 characters.</td></tr>
                    <tr><td><code>description</code></td><td>Optional. Cut at 300 characters.</td></tr>
                  </tbody>
                </table>
              </div>
            </Fold>

            <h3 id="config-check">Check</h3>
            <p>Reads one record and tests conditions in order. The first failure gives the reason code.</p>
            <Code>{S.checkCall}</Code>
            <Fold title="Definition and fields">
              <p className="label">With a database connector</p>
              <Code>{S.checkSql}</Code>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Field</th><th>Rule</th></tr></thead>
                  <tbody>
                    <tr><td><code>connector</code></td><td>A connector ID from the console (<code>con_...</code>) or <code>sample</code>.</td></tr>
                    <tr><td><code>query</code></td><td>Database connectors. One SELECT of up to 1,000 characters, no <code>;</code>, no comments. No words that write or change things, such as <code>insert</code>, <code>update</code>, <code>delete</code>, <code>drop</code>, <code>alter</code>, <code>create</code>, <code>grant</code>, <code>truncate</code>, <code>copy</code>, <code>call</code>, <code>do</code> or <code>set</code>, and no <code>information_schema</code>. The first row is used. On Postgres it runs in a read-only transaction.</td></tr>
                    <tr><td><code>path</code></td><td>REST, Stripe, HubSpot and listed-tool connectors, in place of <code>query</code>. Placeholders in braces are filled with the URL-encoded parameter values. The API must answer with a JSON object. A 404 counts as "no record".</td></tr>
                    <tr><td><code>tool</code></td><td>MCP server connectors, in place of <code>query</code>. The name of one tool. The check's parameters are passed as its arguments, so their names must match.</td></tr>
                    <tr><td><code>params</code></td><td>Up to 4, each with a <code>pattern</code>: a regular expression of up to 120 characters the whole value must match. Passed to the query as <code>$1</code>, <code>$2</code> and so on, in listed order. The caller sends exactly these, as text of up to 64 characters.</td></tr>
                    <tr><td><code>conditions</code></td><td>1 to 15. <code>field</code> is a column name, or a dotted path such as <code>billing.overdue</code> for nested JSON.</td></tr>
                    <tr><td><code>fail</code></td><td>The reason code: lowercase letters, digits and <code>_</code>, up to 40 characters. <code>ok</code> and <code>not_found</code> are reserved.</td></tr>
                    <tr><td>Fail codes</td><td>At most 14 different ones. An answer may carry 4 bits, which is 16 reason codes including <code>ok</code> and <code>not_found</code>. More is refused with <code>over_contract_limit</code>.</td></tr>
                  </tbody>
                </table>
              </div>
              <p className="label">With a REST connector</p>
              <Code>{S.checkRest}</Code>
            </Fold>
            <Fold title="Condition operators">
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Operator</th><th>The condition passes when</th></tr></thead>
                  <tbody>
                    {CONDITION_OPS.map((op) => (<tr key={op}><td><code>{op}</code></td><td>{OP_HELP[op] ?? ""}</td></tr>))}
                  </tbody>
                </table>
              </div>
            </Fold>

            <h3 id="config-lookup">Lookup (off by default)</h3>
            <p>Returns a short, fixed list of fields from one record. Switch it on per company under Settings in the console.</p>
            <p className="small muted">New, and not yet reviewed by a second person. With it on, an agent receives field values, not only yes or no.</p>
            <Code>{S.lookupCall}</Code>
            <Fold title="Definition and rules">
              <Code>{S.lookupDef}</Code>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Field</th><th>Rule</th></tr></thead>
                  <tbody>
                    <tr><td><code>connector</code>, <code>query</code>, <code>path</code>, <code>tool</code>, <code>params</code></td><td>As for a <a href="#config-check">check</a>.</td></tr>
                    <tr><td><code>fields</code></td><td>1 to 5. The name is what the agent sees; <code>from</code> is the column or dotted path in the record.</td></tr>
                    <tr><td><code>type: "enum"</code></td><td>2 to 16 <code>values</code> you list. A record value that is not one of them is released as <code>null</code>.</td></tr>
                    <tr><td><code>type: "boolean"</code></td><td><code>true</code> or <code>false</code>.</td></tr>
                    <tr><td><code>type: "date"</code></td><td>The day only, as <code>YYYY-MM-DD</code> (UTC), from 1970 to 2099.</td></tr>
                    <tr><td><code>type: "number"</code></td><td>Needs <code>min</code>, <code>max</code> and <code>step</code>, at most 65,535 possible values. Rounded to the step; outside the range is <code>null</code>.</td></tr>
                    <tr><td>Width</td><td>One answer may carry 64 bits. A wider definition is refused with <code>invalid_config</code>.</td></tr>
                  </tbody>
                </table>
              </div>
              <ul>
                <li>There is no text type. Text, objects and lists in a record are never released.</li>
                <li>A request cannot name fields. The list is fixed when you save the definition.</li>
                <li>Each answer is charged at its full width to the agent's lookup budget, and logged with the values released.</li>
                <li>The switch is in the console only. An API key cannot turn it on. Off stops every lookup at once.</li>
                <li>An agent gets a lookup only when you tick it for that agent.</li>
              </ul>
            </Fold>

            <h3 id="config-personal-total">Personal total</h3>
            <p>A range, computed from the person's bank export.</p>
            <Code>{S.totalCall}</Code>
            <Fold title="Definition and fields">
              <Code>{S.personalTotal}</Code>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Field</th><th>Rule</th></tr></thead>
                  <tbody>
                    <tr><td><code>direction</code></td><td><code>spend</code> or <code>income</code>.</td></tr>
                    <tr><td><code>category</code></td><td><code>all</code> or one of {CATEGORIES.map((c, i) => (<span key={c}>{i > 0 ? ", " : ""}<code>{c}</code></span>))}. For income, every incoming amount counts.</td></tr>
                    <tr><td><code>months</code></td><td>1, 3, 6 or 12. A month is 30 days back from now.</td></tr>
                    <tr><td><code>metric</code></td><td><code>monthly_average</code> (the default) or <code>total</code>.</td></tr>
                    <tr><td><code>buckets</code></td><td>2 to 7 increasing numbers: the boundaries between ranges, so 4 boundaries give 5 ranges. A value equal to a boundary falls into the range above it.</td></tr>
                  </tbody>
                </table>
              </div>
            </Fold>

            <h3 id="config-company-total">Company total</h3>
            <p>A head count from your database, hidden when the group is too small.</p>
            <Code>{S.companyTotalCall}</Code>
            <Fold title="Definition and fields">
              <Code>{S.companyTotal}</Code>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Field</th><th>Rule</th></tr></thead>
                  <tbody>
                    <tr><td><code>query</code></td><td>No parameters. Must start with <code>SELECT count(</code> and return one number in the first column of the first row. The query rules of checks apply.</td></tr>
                    <tr><td><code>min_group</code></td><td>Default 10, and not below 10. A number below it gives "too few to show" (<code>bucket</code> is -1).</td></tr>
                    <tr><td><code>kind</code></td><td><code>personal</code> needs a person's grant, <code>company</code> an agent's grant. Otherwise the call fails with <code>wrong_mode</code>.</td></tr>
                  </tbody>
                </table>
              </div>
            </Fold>

            <h3 id="config-profile">Profile form</h3>
            <p>Relay suggests a value per attribute from the person's documents. The person ticks what to share.</p>
            <Code>{S.profileCall}</Code>
            <Fold title="Definition and fields">
              <Code>{S.profileForm}</Code>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Field</th><th>Rule</th></tr></thead>
                  <tbody>
                    <tr><td><code>attributes</code></td><td>1 to 8.</td></tr>
                    <tr><td><code>options</code></td><td>2 to 12 per attribute.</td></tr>
                    <tr><td><code>label</code></td><td>Up to 60 characters.</td></tr>
                    <tr><td><code>hints</code></td><td>Up to 12 words per option. They help the rule-based suggestion when no AI model is configured.</td></tr>
                  </tbody>
                </table>
              </div>
            </Fold>
          </section>

          {/* ---------- connectors ---------- */}
          <section className="flow" id="connectors">
            <h2>Connectors</h2>
            <h3>Personal sources</h3>
            <p>The person adds these in the approval window. Up to 12 per person and app, every stored secret encrypted.</p>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Source</th><th>Used by</th><th>What Relay stores</th></tr></thead>
                <tbody>
                  <tr><td>Calendar file (.ics)</td><td><code>find_slots</code></td><td>Event timing only. No titles, attendees, locations or descriptions.</td></tr>
                  <tr><td>Live calendar address</td><td><code>find_slots</code></td><td>The address only.</td></tr>
                  <tr><td>Google Calendar sign-in</td><td><code>find_slots</code></td><td>A refresh token limited to free/busy.</td></tr>
                  <tr><td>Outlook calendar sign-in</td><td><code>find_slots</code></td><td>A refresh token limited to basic calendar reading.</td></tr>
                  <tr><td>GitHub sign-in</td><td><code>rank_options</code>, <code>profile</code></td><td>A few lines of counts. No token, no repository names.</td></tr>
                  <tr><td>Bank sign-in</td><td><code>aggregate</code></td><td>A session id from the bank service. No bank login, no rows.</td></tr>
                  <tr><td>Stripe key</td><td><code>aggregate</code></td><td>The person's restricted, read-only key.</td></tr>
                  <tr><td>Document upload</td><td><code>rank_options</code>, <code>profile</code></td><td>The text.</td></tr>
                  <tr><td>Bank export (CSV)</td><td><code>aggregate</code></td><td>Date, signed amount and category per row.</td></tr>
                  <tr><td>Sample data</td><td>All personal operations</td><td>No personal data.</td></tr>
                </tbody>
              </table>
            </div>
            <Fold title="Formats and limits">
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Source</th><th>Details</th></tr></thead>
                  <tbody>
                    <tr><td>Calendar file</td><td>Stored per event: start, duration, time zone, repeat rule, skipped dates. The rest is dropped while parsing. Up to 5,000 events. Cancelled and "free" events are ignored. All-day events count only when marked busy.</td></tr>
                    <tr><td>Live calendar address</td><td>Private https feeds from Google Calendar, Outlook, iCloud, Proton Calendar, Fastmail, Cal.com and Zoho. Fetched on each operation, up to 5 MB, 8 seconds.</td></tr>
                    <tr><td>Google Calendar sign-in</td><td>Offered when the deployment has Google credentials. Reads busy times of the primary calendar.</td></tr>
                    <tr><td>Outlook calendar sign-in</td><td>Offered when the deployment has Microsoft credentials. Asks for <code>Calendars.ReadBasic</code>: times and free/busy state, no event bodies. Relay requests only start, end and state. "Free" and cancelled events are ignored.</td></tr>
                    <tr><td>GitHub sign-in</td><td>Offered when the deployment has GitHub credentials and the app lists <code>github</code> under <code>sources</code>. Relay asks one question (account age, repository and contribution counts, languages by size), writes a short summary and gives the access back. The default scope is <code>read:user</code>.</td></tr>
                    <tr><td>Bank sign-in</td><td>Through Enable Banking, offered when the deployment has its application id and key. The person signs in at their own bank. Booked transactions of the last 12 months are read on each operation and reduced to date, signed amount and category as they arrive. Many banks allow only a few reads a day.</td></tr>
                    <tr><td>Stripe key</td><td>Offered when the app lists <code>stripe</code> under <code>sources</code>. Takes a restricted key (<code>rk_</code>) with read access to Balance; secret keys are refused. Revenue is read as one net figure per day: payments less refunds and disputes. Up to 5,000 balance transactions in 12 months; a busier account gets no answer, never a partial one. Test keys are refused in production unless <code>STRIPE_TEST_KEYS=on</code>.</td></tr>
                    <tr><td>Document upload</td><td>Text files (.txt, .md, .csv, .json), up to 400,000 characters per file. One computation uses at most 24,000 characters across all documents.</td></tr>
                    <tr><td>Bank export</td><td>Needs a date and an amount column (or debit and credit). Common German, Italian, Spanish and English column names are recognised. Up to 20,000 rows. Description and merchant text are dropped after categorising.</td></tr>
                    <tr><td>Sample data</td><td>A built-in sample calendar, sample notes and a sample bank history.</td></tr>
                    <tr><td>Uploads</td><td>The approval window accepts files of up to 4 MB.</td></tr>
                  </tbody>
                </table>
              </div>
            </Fold>

            <h3>Company connectors</h3>
            <p>Added on the app's Data tab in the console.</p>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Connector</th><th>Used by</th><th>What Relay stores</th></tr></thead>
                <tbody>
                  <tr><td>Postgres</td><td><code>check</code>, <code>aggregate</code></td><td>The connection string.</td></tr>
                  <tr><td>REST / JSON API</td><td><code>check</code></td><td>The base address and one optional auth header.</td></tr>
                  <tr><td>Stripe</td><td><code>check</code></td><td>A restricted, read-only key.</td></tr>
                  <tr><td>HubSpot</td><td><code>check</code></td><td>An access token.</td></tr>
                  <tr><td>MCP server</td><td><code>check</code></td><td>The server address and one optional auth header.</td></tr>
                  <tr><td>A tool from the list ({presetToolCount()} tools)</td><td><code>check</code></td><td>A read key, and for some tools an account name or a second credential.</td></tr>
                  <tr><td>Sample tables (<code>sample</code>)</td><td><code>check</code>, <code>aggregate</code></td><td>Nothing.</td></tr>
                </tbody>
              </table>
            </div>
            <Fold title="Rules and limits">
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Connector</th><th>Details</th></tr></thead>
                  <tbody>
                    <tr><td>Postgres</td><td>Registered SELECT queries only, values as parameters, each in a read-only transaction. Use a read-only database user too. The host must be a public host name; IP addresses and private network names are refused.</td></tr>
                    <tr><td>REST / JSON API</td><td>https only. GET requests to the registered path. Response up to 1 MB, 8 seconds, redirects are not followed.</td></tr>
                    <tr><td>Stripe</td><td>One object by id: <code>path</code> is, for example, <code>/charges/{"{charge_id}"}</code>. Charges, payment intents, refunds, disputes, customers, subscriptions, invoices, products, prices and checkout sessions. Lists are not reachable. Times are converted from seconds to milliseconds, so <code>within_days</code> works. Secret keys are refused.</td></tr>
                    <tr><td>HubSpot</td><td>One record by id, <code>/deals/{"{deal_id}"}</code>, or by a unique property, <code>/contacts/email/{"{email}"}</code>. Contacts, companies, deals, tickets, products, line items and orders. Relay asks HubSpot only for the properties the check's conditions name; use them as field names.</td></tr>
                    <tr><td>MCP server</td><td>https only. The check names a <code>tool</code>; its parameters are passed as the tool's arguments. Relay reads the structured result, or the first text block when it is JSON. A tool error counts as "no record". Speaks the 2026-07-28 protocol and falls back to the older handshake. The server is tried once when added.</td></tr>
                    <tr><td>A tool from the list</td><td>One record by id. <code>path</code> is the tool's own path to that record, as listed below; a segment in braces is one of the check's parameters or a fixed id you write in. Only the listed paths can be read. Relay unwraps the record, so use the tool's own field names, with dots for nested ones.</td></tr>
                    <tr><td>Sample tables</td><td>Two built-in demo tables, <code>demo_orders</code> and <code>demo_customers</code>.</td></tr>
                    <tr><td>Connector ID</td><td>Shown in the console, starting with <code>con_</code>.</td></tr>
                  </tbody>
                </table>
              </div>
            </Fold>
            <Fold title="Tools on the list">
              <p>Each tool was written from its public API reference. "Confirmed" means the live service refused a made-up key at this address on 12 November 2026, so the address and the way the key is sent are right. "Matches the description" means the paths, the way the key is sent and the place of the record agree with the API description the tool itself publishes, compared on 12 November 2026. No tool on this list has been run with a real account yet.</p>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Tool</th><th>Records a check can read</th><th>Needs</th><th>Address and key format</th><th>Record shape</th></tr></thead>
                  <tbody>
                    {presetCards().map((p) => (
                      <tr key={p.id}>
                        <td><a href={p.docs}>{p.name}</a><br /><span className="small muted">{p.group}</span></td>
                        <td>{p.paths.map((path) => <div key={path}><code>{path}</code></div>)}</td>
                        <td>{[p.account?.label, p.user?.label, p.credential].filter(Boolean).join(", ")}</td>
                        <td>{p.proof === "docs" ? "From the reference" : p.proof === "wire" ? "Confirmed" : "Run live"}</td>
                        <td>{p.spec ? <a href={p.spec}>Matches the description</a> : "Not compared"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Fold>
          </section>

          {/* ---------- errors ---------- */}
          <section className="flow" id="errors">
            <h2>Error codes</h2>
            <p>Branch on <code>error.code</code>. Messages are for people and may change.</p>
            {ERRORS.map((g) => (
              <Fold key={g.group} title={g.group}>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Code</th><th>HTTP</th><th>When</th></tr></thead>
                    <tbody>
                      {g.rows.map(([code, status, text]) => (<tr key={code}><td><code>{code}</code></td><td className="nowrap">{status}</td><td>{text}</td></tr>))}
                    </tbody>
                  </table>
                </div>
              </Fold>
            ))}
            <p className="small muted">
              These need a new approval, or the agent's questions saved again: <code>grant_revoked</code>, <code>grant_expired</code>, <code>not_in_grant</code>, <code>definition_changed</code>,{" "}
              <code>operation_not_granted</code>. Console forms show the message only.
            </p>
          </section>

          {/* ---------- limits ---------- */}
          <section className="flow" id="limits">
            <h2>Limits</h2>
            <p>Disclosure budgets come from the <Link href="/contracts">contracts</Link>.</p>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Operation</th><th>Max per answer</th><th>New answers / 30 days</th><th>Total / 30 days</th><th>Same answer for</th></tr></thead>
                <tbody>
                  {contracts.map((c) => (
                    <tr key={c.operation}>
                      <td><Link href={`/contracts#${c.operation}`}><code>{c.operation}</code></Link></td>
                      <td>{c.disclosure.max_bits_per_call} bits</td>
                      <td>{c.disclosure.calls_per_30_days.toLocaleString("en-GB")}</td>
                      <td>{c.disclosure.bits_per_30_days.toLocaleString("en-GB")} bits</td>
                      <td>{c.disclosure.cache_hours === 1 ? "1 hour" : `${c.disclosure.cache_hours} hours`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Fold title="How budgets are counted">
              <ul>
                <li>Per person, per app and per operation. A new approval by the same person does not reset them.</li>
                <li>The 30-day period starts when the person first appears for the app.</li>
                <li>In company mode the budget is per agent, and survives new questions, a new token and removing and adding the agent.</li>
                <li>Charged before data is read. A request that then fails in fetch or compute still counts.</li>
                <li>The same question inside the contract's time window returns the stored answer and uses no budget.</li>
                <li>Time windows follow the UTC clock: a 24-hour window is one UTC day, a 1-hour window is one clock hour.</li>
              </ul>
            </Fold>
            <Fold title="Sizes and counts">
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Thing</th><th>Limit</th></tr></thead>
                  <tbody>
                    <tr><td>Request body</td><td>200,000 characters. Configuration: 400,000. Source upload: 4,200,000.</td></tr>
                    <tr><td>Link token</td><td>30 minutes, one use, 1 to 5 IDs per section.</td></tr>
                    <tr><td><code>return_url</code></td><td>500 characters, same origin.</td></tr>
                    <tr><td>Grant lifetime</td><td>Person: 1, 7, 30 or 90 days. Permission: 1 to 365 days, default 90.</td></tr>
                    <tr><td>Origins per app</td><td>10. https only; http is accepted for <code>localhost</code> and <code>127.0.0.1</code>.</td></tr>
                    <tr><td>Subject ID</td><td>120 characters</td></tr>
                    <tr><td>Definitions</td><td>30 per section. Sizes per kind are under <a href="#config">Configuration</a>.</td></tr>
                    <tr><td>Sources per person and app</td><td>12</td></tr>
                    <tr><td><code>find_slots</code></td><td>Start date today to 60 days ahead. Window 3, 7 or 14 days. Slots of 30, 45 or 60 minutes on a 30-minute grid, 08:00 to 20:00 in the person's time zone. None within two hours from now. Up to 3 slots. Weekdays only unless <code>days</code> is <code>all</code>.</td></tr>
                    <tr><td><code>rank_options</code></td><td><code>top_k</code> from 1 to 3.</td></tr>
                    <tr><td>Agent tokens</td><td>One per grant.</td></tr>
                    <tr><td>Branding logo</td><td>150 KB.</td></tr>
                    <tr><td>Console session</td><td>14 days.</td></tr>
                  </tbody>
                </table>
              </div>
            </Fold>
          </section>

          {/* ---------- self-hosting ---------- */}
          <section className="flow" id="self-hosting">
            <h2>Self-hosting</h2>
            <p>One Next.js application. Needs Node.js 22.12 or newer.</p>
            <Code>{S.local}</Code>
            <Fold title="Development defaults">
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Not set</th><th>What happens</th></tr></thead>
                  <tbody>
                    <tr><td><code>DATABASE_URL</code></td><td>An embedded Postgres-compatible database in <code>./.relay-data</code>.</td></tr>
                    <tr><td><code>RELAY_MASTER_KEY</code></td><td>A fixed development key. It is not secret. Do not put real data into a development server.</td></tr>
                    <tr><td><code>SIGNUP_CODE</code></td><td>The sign-up code is <code>relay-dev</code>.</td></tr>
                  </tbody>
                </table>
              </div>
              <p className="small muted">The five demo apps and their sample tables are created on first use. The test runner sets the Node.js minimum.</p>
            </Fold>
            <Fold title="Environment variables">
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Variable</th><th>Purpose</th><th>In production</th></tr></thead>
                  <tbody>
                    <tr><td><code>RELAY_MASTER_KEY</code></td><td>64 hex characters. Wraps the keys that encrypt stored sources. Generate with <code>openssl rand -hex 32</code>.</td><td>Required; Relay does not run without it. Keep it stable and backed up: sources cannot be read without it.</td></tr>
                    <tr><td><code>DATABASE_URL</code></td><td>Postgres connection string.</td><td>Use Postgres. Tables are created on first connection.</td></tr>
                    <tr><td><code>APP_URL</code></td><td>Public address. Used in approval links, receipts links, the MCP address and the Google redirect.</td><td>Set it to your https address.</td></tr>
                    <tr><td><code>SIGNUP_CODE</code></td><td>The code a new client needs to create a console account.</td><td>Without it nobody can create an account.</td></tr>
                    <tr><td><code>ANTHROPIC_API_KEY</code></td><td>Key for the AI model used by <code>rank_options</code> and profile suggestions.</td><td>Optional. Without a key these run on rules.</td></tr>
                    <tr><td><code>RELAY_MODEL</code></td><td>Model name. Default <code>claude-haiku-5-5</code>.</td><td>Optional.</td></tr>
                    <tr><td><code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code></td><td>Turn on Google Calendar sign-in, limited to free/busy.</td><td>Optional. Redirect address at Google: <code>APP_URL/api/oauth/google/callback</code>.</td></tr>
                    <tr><td><code>MICROSOFT_CLIENT_ID</code>, <code>MICROSOFT_CLIENT_SECRET</code></td><td>Turn on Outlook calendar sign-in, limited to times and free/busy.</td><td>Optional. Redirect address at Microsoft: <code>APP_URL/api/oauth/microsoft/callback</code>.</td></tr>
                    <tr><td><code>ENABLE_BANKING_APP_ID</code>, <code>ENABLE_BANKING_PRIVATE_KEY</code></td><td>Turn on bank sign-in through Enable Banking. The key is the application's .pem file, base64-encoded.</td><td>Optional. Real customers need a contract with Enable Banking; the sandbox does not. Redirect address: <code>APP_URL/api/oauth/bank/callback</code>.</td></tr>
                    <tr><td><code>GITHUB_CLIENT_ID</code>, <code>GITHUB_CLIENT_SECRET</code>, <code>GITHUB_SCOPE</code></td><td>Turn on the GitHub work summary. The scope defaults to <code>read:user</code>.</td><td>Optional. Redirect address at GitHub: <code>APP_URL/api/oauth/github/callback</code>.</td></tr>
                    <tr><td><code>STRIPE_TEST_KEYS</code></td><td><code>on</code> accepts Stripe test keys in production.</td><td>Optional. Leave off when answers must rest on real money.</td></tr>
                    <tr><td><code>RELAY_LLM</code></td><td><code>off</code> turns the model off even when a key is set.</td><td>Optional.</td></tr>
                    <tr><td><code>RELAY_LLM_BASE_URL</code></td><td>Points model calls at another address.</td><td>Optional.</td></tr>
                    <tr><td><code>RELAY_DATA_DIR</code></td><td>Moves the embedded database.</td><td>Optional.</td></tr>
                  </tbody>
                </table>
              </div>
            </Fold>
            <Fold title="Production notes">
              <ul>
                <li>Serve Relay over https on its own origin. The approval, receipts and console pages limit framing and forbid caching.</li>
                <li>Relay calls only public https hosts. Addresses pointing into a private network are refused.</li>
                <li>Not built: billing, email receipts and OAuth for MCP. See <Link href="/trust">Trust</Link> for the full list.</li>
              </ul>
            </Fold>
          </section>
        </div>
      </div>
    </Site>
  );
}
