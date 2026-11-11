import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "@/app/components/Site";
import { Icon } from "@/app/components/Icon";
import { CATEGORIES, CONDITION_OPS } from "@/lib/config";
import { CONTRACTS } from "@/lib/contracts";
import "../public-pages.css";

export const metadata: Metadata = {
  title: "Docs",
  description: "Developer documentation for Relay: quickstarts, API reference, configuration shapes, connectors, error codes, limits and self-hosting.",
};

const TOC: [string, string][] = [
  ["concepts", "Concepts"],
  ["quickstart-personal", "Quickstart: personal mode"],
  ["quickstart-company", "Quickstart: company mode"],
  ["api", "API reference"],
  ["sdk", "Browser SDK"],
  ["mcp", "MCP server for agents"],
  ["config", "Configuration shapes"],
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
  // Fetch the link token from your own backend before the click,
  // so the window opens directly inside the click handler.
  let linkToken = null;
  fetch("/your-backend/relay-link", { method: "POST" })
    .then((r) => r.json())
    .then((j) => { linkToken = j.link_token; });

  document.getElementById("connect").addEventListener("click", async () => {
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
  agentTokenRes: String.raw`{ "agent_token": "rg_...", "mcp_url": "https://YOUR-RELAY/api/mcp" }`,
  claude: String.raw`claude mcp add --transport http relay https://YOUR-RELAY/api/mcp \
  --header "Authorization: Bearer rg_..."`,
  mcpCall: String.raw`curl -X POST https://YOUR-RELAY/api/mcp \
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
  healthRes: String.raw`{ "ok": true, "apps": 5, "ai": "rules", "google_calendar": false }`,
  connectState: String.raw`{
  "app": { "name": "Luma Tutoring" },
  "origin": "https://app.example.com",
  "return_url": null,
  "expires_at": "...",
  "operations": [ { "operation": "find_slots", "title": "Find options", "gets": "...", "never_sees": "...", "source": "calendar", "compute": "rules" } ],
  "scope": { "candidate_sets": [], "aggregates": [], "profiles": [] },
  "needed": [ { "kind": "calendar", "connected": [ { "id": "con_...", "kind": "calendar_sample", "label": "Sample calendar", "added_at": "..." } ] } ],
  "google_calendar": false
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
      "query": "select status, total, delivered_at, final_sale, country, tracking_code, created_at, plan, is_business, gift_card from orders where order_id = $1 and customer_id = $2",
      "params": {
        "order_id": { "pattern": "NW-[0-9]{4}" },
        "customer_id": { "pattern": "C-[0-9]{1,8}" }
      },
      "conditions": [
        { "field": "status",        "op": "eq",              "value": "delivered",        "fail": "not_delivered_yet" },
        { "field": "status",        "op": "ne",              "value": "refunded",         "fail": "already_refunded" },
        { "field": "total",         "op": "gt",              "value": 0,                  "fail": "free_order" },
        { "field": "total",         "op": "gte",             "value": 5,                  "fail": "below_minimum" },
        { "field": "total",         "op": "lt",              "value": 2000,               "fail": "needs_manager" },
        { "field": "total",         "op": "lte",             "value": 1500,               "fail": "needs_second_check" },
        { "field": "country",       "op": "in",              "value": ["DE", "FR", "IT"], "fail": "country_not_covered" },
        { "field": "plan",          "op": "not_in",          "value": ["trial"],          "fail": "trial_account" },
        { "field": "is_business",   "op": "is_true",                                      "fail": "private_customer" },
        { "field": "final_sale",    "op": "is_false",                                     "fail": "final_sale_item" },
        { "field": "tracking_code", "op": "exists",                                       "fail": "no_tracking" },
        { "field": "delivered_at",  "op": "within_days",     "value": 30,                 "fail": "outside_30_day_window" },
        { "field": "created_at",    "op": "older_than_days", "value": 1,                  "fail": "too_recent" }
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
  eq: "The field equals value. Values of different types are compared as text.",
  ne: "The field does not equal value.",
  gt: "The field, read as a number, is greater than value.",
  gte: "The field, read as a number, is greater than or equal to value.",
  lt: "The field, read as a number, is less than value.",
  lte: "The field, read as a number, is less than or equal to value.",
  in: "The field is one of the entries of value, which must be a list. Compared as text.",
  not_in: "The field is none of the entries of value, which must be a list.",
  is_true: "The field is true, \"true\" or 1. No value needed.",
  is_false: "The field is false, \"false\", 0, null or missing. No value needed.",
  exists: "The field is present and is not null or empty text. No value needed.",
  within_days: "The field is a time (milliseconds, an ISO date or a database timestamp) no more than value days in the past.",
  older_than_days: "The field is a time more than value days in the past.",
};

const ERRORS: [string, string, string][] = [
  ["unauthorized", "401", "The API key or agent token is missing, unknown or revoked."],
  ["invalid_json", "400", "The request body is not a JSON object."],
  ["too_large", "400", "The request body, an uploaded file or a fetched response is larger than allowed."],
  ["internal_error", "500", "An unexpected failure inside Relay. No detail is returned."],
  ["unknown_operation", "404", "There is no operation with that name."],
  ["grant_not_found", "404", "The grant does not exist or belongs to another app. Both cases give the same answer."],
  ["grant_revoked", "403", "The grant was revoked by the person, the app or the console."],
  ["grant_expired", "403", "The grant has passed its end date."],
  ["grant_inactive", "403", "An agent token was requested for a revoked or expired grant."],
  ["operation_not_granted", "403", "The grant does not cover that operation."],
  ["wrong_mode", "400", "The operation, link or definition does not fit the app's mode."],
  ["invalid_input", "400", "The input does not match the contract's input schema. The message names the field."],
  ["invalid_timezone", "400", "find_slots: the time zone is not known."],
  ["invalid_date", "400", "find_slots: date_from is not a real date."],
  ["window_out_of_range", "400", "find_slots: date_from is before today or more than 60 days ahead."],
  ["invalid_params", "400", "check: the parameters are not exactly the registered ones, or a value does not match its pattern."],
  ["unknown_candidate_set", "404", "rank_options: the candidate set is not registered."],
  ["unknown_aggregate", "404", "aggregate: the total is not registered."],
  ["unknown_profile", "404", "profile: the form is not registered."],
  ["unknown_check", "404", "check: the check is not registered."],
  ["not_in_grant", "403", "The definition exists. This grant does not cover it."],
  ["definition_changed", "403", "The definition was changed after the grant was created. A new approval or policy grant is needed."],
  ["over_contract_limit", "403", "One answer to this request could reveal more than the contract allows."],
  ["budget_exhausted", "429", "The grant's 30-day budget or call count for this operation is used up. The error also carries bits_left, calls_left and resets_at."],
  ["no_source", "409", "The person has not connected the kind of source this operation needs."],
  ["source_unavailable", "400 or 502", "A live source could not be read: Google access expired, or the company database or API failed."],
  ["feed_unreachable", "400", "A live calendar address could not be read or did not return a calendar."],
  ["connector_missing", "409", "The company connector named in the definition no longer exists."],
  ["connector_mismatch", "400", "A query was used with a REST connector, or a path with a database connector."],
  ["compute_failed", "502", "The operation failed in an unexpected way. Nothing was released."],
  ["release_blocked", "502", "The result did not pass the release check. Nothing was released."],
  ["invalid_operations", "400", "Link tokens and policy grants: the operation list is empty or names an operation the mode does not allow."],
  ["invalid_origin", "400", "Link tokens: origin is not a web address."],
  ["origin_not_registered", "403", "Link tokens: origin is not in the app's list of registered origins."],
  ["invalid_return_url", "400", "Link tokens: return_url is not a web address, is on another origin, or is longer than 500 characters."],
  ["invalid_subject", "400", "Link tokens: subject is empty or longer than 120 characters."],
  ["missing_scope", "400", "A list of IDs is missing: 1 to 5 per link token, or no checks or totals are registered for a policy grant."],
  ["unknown_id", "400", "An ID in the scope list is not registered for this app."],
  ["invalid_config", "400", "A definition is not valid. The message says which one and why."],
  ["receipt_not_found", "404", "No released operation with that receipt ID for this app."],
  ["link_not_found", "404", "Consent window: the link token is not valid."],
  ["link_used", "403", "Consent window: the link was already approved or declined."],
  ["link_expired", "403", "Consent window: the link is older than 30 minutes."],
  ["missing_source", "400", "Consent window: approval was sent before a needed source was connected."],
  ["too_many_sources", "400", "Consent window: the person already has 12 sources."],
  ["unknown_source", "400", "Consent window: the source kind is not supported."],
  ["source_not_found", "404", "The source to remove is not connected."],
  ["not_a_calendar", "400", "The uploaded file is not an .ics calendar."],
  ["empty_file / not_text", "400", "The uploaded document is empty or is not a text file."],
  ["not_a_bank_export", "400", "No date and amount columns, or no transactions, were found in the CSV."],
  ["invalid_url / blocked_host", "400", "An address is not https, carries credentials, points to a private network, or is not an allowed calendar provider."],
  ["google_not_configured", "400", "This deployment has no Google credentials."],
  ["google_failed / invalid_state", "400", "Google sign-in did not complete, or the attempt is older than 15 minutes."],
  ["not_found", "404", "Receipts page: the receipts link is not valid."],
];


function Code({ children }: { children: string }) {
  return <pre><code>{children}</code></pre>;
}

function Ep({ method, path, auth, summary, request, response, errors, children }: { method: string; path: string; auth: string; summary: string; request?: string; response?: string; errors?: string; children?: React.ReactNode }) {
  return (
    <div className="ep flow">
      <h4><span className="chip">{method}</span><code>{path}</code></h4>
      <p>{summary}</p>
      <dl className="kv">
        <dt>Auth</dt><dd>{auth}</dd>
        {errors ? (<><dt>Errors</dt><dd>{errors}</dd></>) : null}
      </dl>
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
        <h1>Developer documentation</h1>
        <p className="lede">
          Everything on one page: two quickstarts, the API as implemented, the configuration shapes, connectors, error codes, limits and self-hosting. In every snippet{" "}
          <code>https://YOUR-RELAY</code> is the address of your Relay deployment and <code>rk_...</code> is your app's API key.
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
          {/* ---------- concepts ---------- */}
          <section className="flow" id="concepts">
            <h2>Concepts</h2>
            <dl className="terms">
              <div><dt>App</dt><dd>Your product, registered in the console. It has one API key and a mode: personal or company.</dd></div>
              <div><dt>Definition</dt><dd>Something you register in advance: a candidate set, a check, a total or a profile form.</dd></div>
              <div><dt>Grant</dt><dd>Permission to run named operations. A person approves it, or a company sets it as policy.</dd></div>
              <div><dt>Operation</dt><dd>One of five fixed computations. Your server calls it with a grant ID and gets a result.</dd></div>
              <div><dt>Contract</dt><dd>The public rules of an operation: input, output and limits. See <Link href="/contracts">Contracts</Link>.</dd></div>
              <div><dt>Budget</dt><dd>How much a grant may learn per operation in 30 days, counted in bits.</dd></div>
              <div><dt>Receipt</dt><dd>The log entry for one released result. Each result carries its receipt ID.</dd></div>
              <div><dt>Agent token</dt><dd>A bearer token for one grant. An AI agent uses it over MCP.</dd></div>
            </dl>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Secret</th><th>Prefix</th><th>Who holds it</th><th>What it can do</th></tr></thead>
                <tbody>
                  <tr><td>API key</td><td><code>rk_</code></td><td>Your server only</td><td>Create link tokens, run operations, read and revoke grants, issue agent tokens, read and write configuration.</td></tr>
                  <tr><td>Link token</td><td><code>rl_</code></td><td>Your page, then the consent window</td><td>Open one consent session. Valid for 30 minutes, usable once.</td></tr>
                  <tr><td>Grant ID</td><td><code>gr_</code></td><td>Your server</td><td>Nothing on its own. It only works together with your API key.</td></tr>
                  <tr><td>Agent token</td><td><code>rg_</code></td><td>One AI agent</td><td>Call the operations of one grant over MCP.</td></tr>
                  <tr><td>Receipts link</td><td><code>rr_</code></td><td>The person</td><td>Open their receipts page, revoke grants, remove sources. Your app never receives it.</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* ---------- quickstart personal ---------- */}
          <section className="flow" id="quickstart-personal">
            <h2>Quickstart: personal mode</h2>
            <p className="lede">A person approves your app in a consent window. Your server then runs operations under the grant. This example uses <code>find_slots</code>, which needs no registered definition.</p>

            <ol className="numbered procedure">
              <li className="flow">
                <h3>Create an account in the console</h3>
                <p>Open <Link href="/console">the console</Link> and create an account with your email, a password of at least 10 characters and a sign-up code. On a local development server the code is <code>relay-dev</code>.</p>
              </li>
              <li className="flow">
                <h3>Create an app and register your site's origin</h3>
                <p>
                  Choose personal mode and enter the web address of the page that will open the consent window, for example <code>https://app.example.com</code>. Origins must use https;
                  http is accepted for <code>localhost</code> and <code>127.0.0.1</code>. An app can have up to 10 origins. The API key is shown once. Keep it on your server.
                </p>
              </li>
              <li className="flow">
                <h3>Create a link token on your server</h3>
                <p><code>subject</code> is your own ID for the person. Use an opaque ID, since Relay stores it as sent. <code>origin</code> must be one of the app's registered origins.</p>
                <Code>{S.linkToken}</Code>
                <Code>{S.linkTokenRes}</Code>
                <p>The link token is valid for 30 minutes and can be used once. Never create link tokens in the browser, because that needs your API key.</p>
              </li>
              <li className="flow">
                <h3>Open the consent window with the SDK</h3>
                <Code>{S.sdk}</Code>
                <p>
                  The person sees what your app gets and what it never sees, connects a source, chooses how long access lasts (1, 7, 30 or 90 days) and approves or declines. Your
                  page receives only an opaque grant ID.
                </p>
              </li>
              <li className="flow">
                <h3>Run an operation from your server</h3>
                <Code>{S.run}</Code>
                <Code>{S.runRes}</Code>
                <p>
                  <code>date_from</code> must lie between today and 60 days ahead. Asking the same question again within the contract's time window returns the stored answer with{" "}
                  <code>"cached": true</code> and does not use budget.
                </p>
              </li>
              <li className="flow">
                <h3>The person's receipts link</h3>
                <p>
                  After approving, the person sees a private link to their receipts page in the consent window. The page lists every operation with what was released and lets them revoke
                  access and remove sources. There is no account behind it, so the window asks them to keep the link. Your app does not receive this link and cannot show it again
                  later.
                </p>
                <p>Your server can fetch the receipt for any result it received:</p>
                <Code>{S.receipt}</Code>
                <Code>{S.receiptRes}</Code>
              </li>
              <li className="flow">
                <h3>Revoke</h3>
                <p>Your app can end a grant at any time. The person can do the same from their receipts page. After that, every operation under the grant returns <code>grant_revoked</code>.</p>
                <Code>{S.revoke}</Code>
              </li>
            </ol>

            <div className="notice">
              <Icon name="info" />
              <p>
                <b>Other operations.</b> <code>rank_options</code>, <code>aggregate</code> and <code>profile</code> need definitions first. Register them in the console or with{" "}
                <code>PUT /api/v1/config</code>, then name the IDs when you create the link token. See <a href="#config">Configuration shapes</a>.
              </p>
            </div>
          </section>

          {/* ---------- quickstart company ---------- */}
          <section className="flow" id="quickstart-company">
            <h2>Quickstart: company mode</h2>
            <p className="lede">Your company puts data it already holds behind Relay and decides which questions may be asked. Agents and vendors get the answers.</p>

            <ol className="numbered procedure">
              <li className="flow">
                <h3>Create a company-mode app</h3>
                <p>In <Link href="/console">the console</Link>, create an app and choose company mode. Copy the API key when it is shown.</p>
              </li>
              <li className="flow">
                <h3>Add a data connector, or use the sample one</h3>
                <p>
                  On the app's page, add a Postgres database (a connection string) or a REST API (a base address and an optional auth header). The console shows the connector's ID,
                  which starts with <code>con_</code>. Use a read-only database user. To try things first, use the built-in connector <code>sample</code>, which reads two demo tables:{" "}
                  <code>demo_orders</code> and <code>demo_customers</code>.
                </p>
              </li>
              <li className="flow">
                <h3>Register checks and totals</h3>
                <p>Paste the definitions into the configuration editor on the app's page, or send them from your server. The request replaces the whole configuration of the app.</p>
                <Code>{S.putConfig}</Code>
                <p>The shapes are in <a href="#config">Configuration shapes</a>. The console can load a working example that uses the sample connector.</p>
              </li>
              <li className="flow">
                <h3>Create a policy grant in the console</h3>
                <p>
                  Give it a label, tick the operations (<code>check</code>, <code>aggregate</code>) and set how many days it is valid (1 to 365, default 90). The grant covers every
                  check and total registered at that moment and pins each one by hash. If you change a definition later, create a new policy grant.
                </p>
              </li>
              <li className="flow">
                <h3>Call <code>check</code></h3>
                <Code>{S.check}</Code>
                <Code>{S.checkRes}</Code>
              </li>
              <li className="flow">
                <h3>Give an agent an MCP token</h3>
                <p>Press "Agent token" next to the grant in the console, or call the API. The token works for this one grant only. Issuing a new one retires the old one.</p>
                <Code>{S.agentToken}</Code>
                <Code>{S.agentTokenRes}</Code>
                <p>Add the server to Claude Code:</p>
                <Code>{S.claude}</Code>
                <p>The agent now sees one tool per operation in the grant. It can ask the registered questions. It has no way to read the records.</p>
              </li>
            </ol>
          </section>

          {/* ---------- API ---------- */}
          <section className="flow" id="api">
            <h2>API reference</h2>
            <p>
              All bodies are JSON objects. Responses are JSON with <code>cache-control: no-store</code>. An empty request body is read as <code>{"{}"}</code>. Unless noted, a request
              body may be at most 200,000 characters. Every failure has the same shape and an HTTP status that matches the <a href="#errors">error code</a>:
            </p>
            <Code>{S.error}</Code>

            <h3 id="operations">App API</h3>
            <p>Called from your server with <code>Authorization: Bearer rk_...</code>. A missing or unknown key gives <code>401 unauthorized</code>.</p>

            <Ep method="POST" path="/api/v1/link-tokens" auth="API key" summary="Start one consent session for one person. Personal-mode apps only."
              errors="wrong_mode, invalid_operations, invalid_origin, origin_not_registered, missing_scope, unknown_id, invalid_return_url, invalid_subject"
              request={S.linkScoped} response={S.linkTokenRes}>
              <ul>
                <li><code>subject</code> (required): your ID for the person, 1 to 120 characters. The same subject always maps to the same person in Relay.</li>
                <li><code>operations</code> (required): one or more of <code>find_slots</code>, <code>rank_options</code>, <code>aggregate</code>, <code>profile</code>.</li>
                <li><code>origin</code> (required): a registered origin of the app.</li>
                <li><code>candidate_sets</code>, <code>aggregates</code>, <code>profiles</code>: 1 to 5 registered IDs each. Required when the matching operation is in the list.</li>
                <li><code>return_url</code> (optional): a page on the same origin, up to 500 characters. Relay sends the person back there when the consent screen was opened as a full page. See <a href="#sdk">Browser SDK</a>.</li>
              </ul>
              <p className="small muted">Status 201.</p>
            </Ep>

            <Ep method="POST" path="/api/v1/operations/{name}" auth="API key" summary="Run one operation under a grant. name is find_slots, rank_options, check, aggregate or profile."
              errors="unknown_operation, grant_not_found, grant_revoked, grant_expired, operation_not_granted, wrong_mode, invalid_input, the operation's own input errors, over_contract_limit, budget_exhausted, no_source, source_unavailable, feed_unreachable, connector_missing, connector_mismatch, compute_failed, release_blocked"
              request={`{ "grant_id": "gr_...", "input": { ... } }`} response={S.runRes}>
              <ul>
                <li><code>input</code> must match the operation's input schema in the <Link href="/contracts">contract</Link>.</li>
                <li><code>cached</code> is true when a stored answer was returned. It then carries the receipt ID of the original release.</li>
                <li><code>budget</code> is what is left for this grant and operation in the current 30-day period.</li>
                <li>A refused request on one of your grants is written to the log. In personal mode the person sees it on their receipts page.</li>
              </ul>
            </Ep>

            <Ep method="GET" path="/api/v1/grants/{id}" auth="API key" summary="Read a grant's status, scope and remaining budget per operation." errors="grant_not_found" response={S.grantRes}>
              <p className="small muted"><code>kind</code> is <code>person</code> or <code>policy</code>. <code>status</code> is <code>active</code>, <code>revoked</code> or <code>expired</code>.</p>
            </Ep>

            <Ep method="DELETE" path="/api/v1/grants/{id}" auth="API key" summary="Revoke a grant. Its agent token stops working too." errors="grant_not_found" response={`{ "id": "gr_...", "status": "revoked" }`} />

            <Ep method="POST" path="/api/v1/grants/{id}/agent-token" auth="API key" summary="Issue the bearer token an AI agent uses over MCP. One token per grant: a new one retires the old one."
              errors="grant_not_found, grant_inactive" response={S.agentTokenRes}>
              <p className="small muted">Status 201. No request body. Works for person grants and policy grants.</p>
            </Ep>

            <Ep method="GET" path="/api/v1/receipts/{id}" auth="API key" summary="Read the receipt of a released result. Only receipts of your own app are returned." errors="receipt_not_found" response={S.receiptRes} />

            <Ep method="GET" path="/api/v1/config" auth="API key" summary="Read the app's registered definitions, each with the hash that grants pin." response={S.configRes} />

            <Ep method="PUT" path="/api/v1/config" auth="API key" summary="Replace the app's whole configuration. Sections you leave out are removed. The body may be up to 400,000 characters."
              errors="invalid_config" request={`{ "candidate_sets": { ... }, "checks": { ... }, "aggregates": { ... }, "profiles": { ... } }`} response={S.configRes}>
              <p className="small muted">Changing a definition changes its hash. Grants that pinned the old hash get <code>definition_changed</code> for that definition.</p>
            </Ep>

            <h3>Public</h3>
            <Ep method="GET" path="/api/v1/contracts" auth="None" summary="The contract catalogue in machine-readable form, each contract with its hash." response={S.contractsRes} />
            <Ep method="GET" path="/api/health" auth="None" summary="Liveness check. ai is model when a model key is configured and rules otherwise." response={S.healthRes} />

            <h3>Agents</h3>
            <Ep method="POST" path="/api/mcp" auth="Agent token: Authorization: Bearer rg_..." summary="The MCP server. JSON-RPC 2.0 over HTTP, one message per request. See the MCP section below.">
              <p className="small muted"><code>GET /api/mcp</code> answers 405.</p>
            </Ep>

            <h3>Consent window</h3>
            <p>
              These endpoints are used by Relay's own consent page at <code>/connect/{"{link_token}"}</code>. The link token in the path is the credential. You do not call them from
              your product; they are listed so that you can see what the window does. All of them fail with <code>link_not_found</code>, <code>link_used</code> or{" "}
              <code>link_expired</code> when the link is no longer usable.
            </p>
            <Ep method="GET" path="/api/connect/{token}" auth="Link token in the path" summary="Everything the consent screen shows: app name, operations with the contract wording, the scoped definitions, and which sources are needed and connected." response={S.connectState} />
            <Ep method="POST" path="/api/connect/{token}/sources" auth="Link token in the path" summary="Connect a source for the person. The body may be up to 4,200,000 characters."
              errors="too_many_sources, unknown_source, too_large, not_a_calendar, feed_unreachable, invalid_url, blocked_host, empty_file, not_text, not_a_bank_export"
              request={S.addSource} response={`{ "id": "con_...", "kind": "calendar_ics", "label": "work.ics", "added_at": "..." }`}>
              <p className="small muted">Status 201. One object per request; the block below shows one example per kind. <code>timezone</code> falls back to Europe/Berlin.</p>
            </Ep>
            <Ep method="DELETE" path="/api/connect/{token}/sources/{id}" auth="Link token in the path" summary="Remove a connected source." errors="source_not_found" response={`{ "ok": true }`} />
            <Ep method="POST" path="/api/connect/{token}/propose" auth="Link token in the path" summary="Suggest profile facts from the person's documents for the person to review. Nothing here goes to the app. engine is ai or rules."
              errors="no_source" response={S.proposeRes} />
            <Ep method="POST" path="/api/connect/{token}/approve" auth="Link token in the path" summary="Create the grant. days is 1, 7, 30 or 90; any other value becomes 30. facts holds the ticked profile facts; values that are not registered options are dropped."
              errors="missing_source" request={S.approve} response={S.approveRes}>
              <p className="small muted">Status 201. The window then tells the opening page <code>relay:granted</code> with the grant ID.</p>
            </Ep>
            <Ep method="POST" path="/api/connect/{token}/deny" auth="Link token in the path" summary="Decline. The link is used up and the refusal is logged." response={`{ "origin": "https://app.example.com", "return_url": null }`} />
            <Ep method="GET" path="/api/oauth/google/start?token={link_token}" auth="Link token in the query" summary="Redirects to Google's sign-in page and asks for the free/busy permission only. Available when the deployment has Google credentials." errors="google_not_configured" />
            <Ep method="GET" path="/api/oauth/google/callback" auth="One-time state value from the start step" summary="Stores the Google refresh token encrypted as a calendar source and redirects back to the consent window. A sign-in attempt is valid for 15 minutes." errors="invalid_state, google_failed" />

            <h3>Receipts page</h3>
            <p>Used by the person's receipts page at <code>/r/{"{receipt_token}"}</code>. The receipt token in the path is the credential.</p>
            <Ep method="POST" path="/api/r/{token}/revoke" auth="Receipt token in the path" summary="The person revokes one of their grants." errors="not_found, grant_not_found" request={`{ "grant_id": "gr_..." }`} response={`{ "ok": true }`} />
            <Ep method="POST" path="/api/r/{token}/disconnect" auth="Receipt token in the path" summary="The person removes one of their sources." errors="not_found, source_not_found" request={`{ "connection_id": "con_..." }`} response={`{ "ok": true }`} />

            <h3>Demo backends</h3>
            <p>
              The routes under <code>/api/demo/</code> are the backends of the five built-in demo apps. They are not part of Relay's API. They call the endpoints above with
              the demo apps' own API keys, the same way your server would. The support demo also reads its own sample table, to show what stayed inside.
            </p>
            <p className="small muted">Account, app, connector and policy-grant management happens in the console. There is no REST endpoint for those steps in this version.</p>
          </section>

          {/* ---------- SDK ---------- */}
          <section className="flow" id="sdk">
            <h2>Browser SDK</h2>
            <p>Load <code>/sdk/relay.js</code> from your Relay deployment. It defines one global, <code>Relay</code>, and is licensed under Apache-2.0.</p>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Call</th><th>What it does</th></tr></thead>
                <tbody>
                  <tr><td><code>{"Relay.open({ linkToken })"}</code></td><td>Opens the consent window as a popup (460 by 780) and returns a promise.</td></tr>
                  <tr><td><code>{"Relay.open({ linkToken, baseUrl })"}</code></td><td>Same, for a Relay deployment other than the one the script was loaded from.</td></tr>
                  <tr><td><code>{'Relay.open({ linkToken, fallback: "redirect" })'}</code></td><td>If the browser blocks the popup, the consent screen opens as a full page in the same tab. Afterwards Relay sends the person to the link token's <code>return_url</code>.</td></tr>
                  <tr><td><code>Relay.completed()</code></td><td>Call it on the <code>return_url</code> page. It reads <code>relay_status</code> and <code>relay_grant</code> from the address, removes them from the address bar, and returns the same outcome object as <code>Relay.open</code>, or <code>null</code> when there is nothing to read.</td></tr>
                </tbody>
              </table>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Outcome</th><th>Meaning</th></tr></thead>
                <tbody>
                  <tr><td><code>{'{ status: "granted", grant_id }'}</code></td><td>The person approved. Send the grant ID to your server.</td></tr>
                  <tr><td><code>{'{ status: "declined" }'}</code></td><td>The person declined. Nothing was shared.</td></tr>
                  <tr><td><code>{'{ status: "closed" }'}</code></td><td>The window was closed without a decision.</td></tr>
                  <tr><td>rejects with <code>popup_blocked</code></td><td>The browser blocked the popup and no fallback was set. Call <code>Relay.open</code> directly inside a click handler, or use the redirect fallback.</td></tr>
                  <tr><td>rejects with <code>linkToken is required</code></td><td>No link token was passed.</td></tr>
                </tbody>
              </table>
            </div>
            <p>
              The SDK trusts a message only when it comes from the Relay origin and from the window it opened. The consent window sends its result only to the origin stored in the
              link token. The consent and receipts pages refuse to be shown inside a frame.
            </p>
            <p>
              With the redirect fallback the grant ID arrives in the address of your <code>return_url</code> page, where anyone could type one in. Read the grant on your server
              with <code>GET /api/v1/grants/{"{id}"}</code> before you store it. A grant ID is of no use without your API key.
            </p>
          </section>

          {/* ---------- MCP ---------- */}
          <section className="flow" id="mcp">
            <h2>MCP server for agents</h2>
            <p>
              <code>POST /api/mcp</code> speaks the Model Context Protocol as JSON-RPC 2.0 over HTTP. It is stateless and takes one message per request; batches are refused. The
              only accepted credential is an agent token (<code>rg_...</code>), which is bound to one grant. API keys are not accepted here. OAuth sign-in for MCP is not built.
            </p>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Method</th><th>Result</th></tr></thead>
                <tbody>
                  <tr><td><code>initialize</code></td><td>Server info and the <code>tools</code> capability. The protocol version the client asked for is echoed; the default is <code>2025-06-18</code>.</td></tr>
                  <tr><td><code>tools/list</code></td><td>One tool per operation in the grant. The name is the operation name. The description is the contract's summary plus what is allowed under this grant. Input and output schemas come from the contract.</td></tr>
                  <tr><td><code>tools/call</code></td><td>Runs the operation through the same pipeline as the REST API. The result is in <code>structuredContent</code> and as JSON text in <code>content</code>. <code>_meta</code> carries <code>receipt_id</code>, <code>cached</code> and <code>budget</code>.</td></tr>
                  <tr><td><code>ping</code></td><td>An empty result.</td></tr>
                  <tr><td><code>notifications/initialized</code>, <code>notifications/cancelled</code></td><td>Status 202 with no body.</td></tr>
                </tbody>
              </table>
            </div>
            <Code>{S.mcpCall}</Code>
            <Code>{S.mcpRes}</Code>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Failure</th><th>What the agent gets</th></tr></thead>
                <tbody>
                  <tr><td>An operation is refused (for example <code>budget_exhausted</code>)</td><td>A normal tool result with <code>isError: true</code> and the text <code>code: message</code>.</td></tr>
                  <tr><td>Missing, unknown or revoked token</td><td>HTTP 401 and JSON-RPC error <code>-32001</code>.</td></tr>
                  <tr><td>A tool name that is not in the grant</td><td>JSON-RPC error <code>-32602</code>.</td></tr>
                  <tr><td>Unknown method</td><td>JSON-RPC error <code>-32601</code>.</td></tr>
                  <tr><td>Body is not JSON, or is a batch</td><td>HTTP 400 with <code>-32700</code> or <code>-32600</code>.</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* ---------- config ---------- */}
          <section className="flow" id="config">
            <h2>Configuration shapes</h2>
            <p>
              An app's configuration has up to four sections: <code>candidate_sets</code>, <code>checks</code>, <code>aggregates</code> and <code>profiles</code>. Each section maps
              an ID to a definition and can hold up to 30 entries. IDs use lowercase letters, digits, <code>-</code> and <code>_</code>, up to 40 characters. A <code>title</code> is
              up to 80 characters and defaults to the ID. Grants pin each definition by hash, so a changed definition needs a new approval.
            </p>

            <h3 id="config-candidate-set">Candidate set, for <code>rank_options</code></h3>
            <p>3 to 20 items. Each item has a unique <code>id</code>, a <code>label</code> of up to 80 characters and an optional <code>description</code>, cut at 300 characters. The person sees the labels in the consent window.</p>
            <Code>{S.candidateSet}</Code>
            <Code>{S.rankCall}</Code>

            <h3 id="config-check">Check, for <code>check</code> (company mode)</h3>
            <p>A check reads one record and tests it against conditions in order. The first condition that fails decides the reason code. This example uses a database connector and shows every operator.</p>
            <Code>{S.checkSql}</Code>
            <Code>{S.checkCall}</Code>
            <ul>
              <li><code>connector</code>: a connector ID from the console (<code>con_...</code>) or <code>sample</code>.</li>
              <li><code>query</code> (database): one SELECT statement of up to 1,000 characters, without <code>;</code> and without comments. It may not contain words that write or change things, such as <code>insert</code>, <code>update</code>, <code>delete</code>, <code>drop</code>, <code>alter</code>, <code>create</code>, <code>grant</code>, <code>truncate</code>, <code>copy</code>, <code>call</code>, <code>do</code> or <code>set</code>, and may not read <code>information_schema</code>. The first row is used. On a Postgres connector Relay runs it inside a read-only transaction.</li>
              <li><code>params</code>: up to 4 named parameters. Each has a <code>pattern</code>, a regular expression of up to 120 characters that the whole value must match. Values are passed to the query as <code>$1</code>, <code>$2</code> and so on, in the order they are listed. The caller must send exactly these parameters, as text of up to 64 characters.</li>
              <li><code>conditions</code>: 1 to 15. <code>field</code> is a column name, or a dotted path such as <code>billing.overdue</code> for nested JSON. <code>fail</code> is the reason code: lowercase letters, digits and <code>_</code>, up to 40 characters. <code>ok</code> and <code>not_found</code> are reserved.</li>
              <li>One answer may carry at most 4 bits, which allows 16 different reason codes including <code>ok</code> and <code>not_found</code>. Use at most 14 different fail codes. A check with more is refused with <code>over_contract_limit</code>.</li>
            </ul>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Operator</th><th>The condition passes when</th></tr></thead>
                <tbody>
                  {CONDITION_OPS.map((op) => (<tr key={op}><td><code>{op}</code></td><td>{OP_HELP[op] ?? ""}</td></tr>))}
                </tbody>
              </table>
            </div>
            <p>With a REST connector, use <code>path</code> in place of <code>query</code>. Placeholders in braces are filled with the parameter values, URL-encoded. The API must answer with a JSON object. A 404 counts as "no record".</p>
            <Code>{S.checkRest}</Code>

            <h3 id="config-personal-total">Personal total, for <code>aggregate</code> (personal mode)</h3>
            <p>Computed from the person's bank export.</p>
            <Code>{S.personalTotal}</Code>
            <Code>{S.totalCall}</Code>
            <ul>
              <li><code>direction</code>: <code>spend</code> or <code>income</code>.</li>
              <li><code>category</code>: <code>all</code> or one of {CATEGORIES.map((c, i) => (<span key={c}>{i > 0 ? ", " : ""}<code>{c}</code></span>))}. For income, every incoming amount counts.</li>
              <li><code>months</code>: 1, 3, 6 or 12. A month is counted as 30 days back from now.</li>
              <li><code>metric</code>: <code>monthly_average</code> (the default) or <code>total</code>.</li>
              <li><code>buckets</code>: 2 to 7 increasing numbers. They are the boundaries between ranges, so 4 boundaries give 5 ranges. A value equal to a boundary falls into the range above it.</li>
            </ul>

            <h3 id="config-company-total">Company total with a minimum group size, for <code>aggregate</code> (company mode)</h3>
            <p>The query takes no parameters and must return one number in the first column of the first row. The same query rules as for checks apply.</p>
            <Code>{S.companyTotal}</Code>
            <Code>{S.companyTotalCall}</Code>
            <ul>
              <li><code>min_group</code>: if the number is below it, the answer is "too few to show" (<code>bucket</code> is -1). The default is 10. A company total must be a head count: the query has to start with <code>SELECT count(</code>, and the minimum cannot be set below 10.</li>
              <li>A personal total needs a person's grant and a company total needs a policy grant. Otherwise the call fails with <code>wrong_mode</code>.</li>
            </ul>

            <h3 id="config-profile">Profile form, for <code>profile</code></h3>
            <p>
              1 to 8 attributes, each with 2 to 12 options. Labels are up to 60 characters. On the consent screen Relay suggests a value per attribute from the person's documents;
              the person ticks what to share. <code>hints</code> (up to 12 words per option) help the rule-based suggestion find a match when no AI model is configured.
            </p>
            <Code>{S.profileForm}</Code>
            <Code>{S.profileCall}</Code>
          </section>

          {/* ---------- connectors ---------- */}
          <section className="flow" id="connectors">
            <h2>Connectors</h2>
            <h3>Personal sources</h3>
            <p>The person adds these in the consent window. One person can have up to 12 sources per app. Every stored secret is encrypted.</p>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Source</th><th>Used by</th><th>What Relay stores</th><th>Notes</th></tr></thead>
                <tbody>
                  <tr><td><b>Calendar file</b> (.ics upload)</td><td><code>find_slots</code></td><td>Start, duration, time zone, repeat rule and skipped dates of each event. Titles, attendees, locations and descriptions are dropped while parsing.</td><td>Up to 5,000 events. Cancelled and "free" events are ignored. All-day events count only when marked busy.</td></tr>
                  <tr><td><b>Live calendar address</b></td><td><code>find_slots</code></td><td>The address only.</td><td>Private https feeds from Google Calendar, Outlook, iCloud, Proton Calendar, Fastmail, Cal.com and Zoho. Fetched on each operation, up to 5 MB, 8 seconds.</td></tr>
                  <tr><td><b>Google Calendar sign-in</b></td><td><code>find_slots</code></td><td>A refresh token limited to the free/busy permission.</td><td>Offered when the deployment has Google credentials. Reads busy times of the primary calendar.</td></tr>
                  <tr><td><b>Document upload</b></td><td><code>rank_options</code>, <code>profile</code></td><td>The text, up to 400,000 characters per file.</td><td>Text files (.txt, .md, .csv, .json). At most 24,000 characters across all documents are used in one computation.</td></tr>
                  <tr><td><b>Bank export</b> (CSV upload)</td><td><code>aggregate</code></td><td>Date, signed amount and category per row. Description and merchant text are dropped after categorising.</td><td>Needs a date column and an amount column (or debit and credit columns). Common German, Italian, Spanish and English column names are recognised. Up to 20,000 rows.</td></tr>
                  <tr><td><b>Sample data</b></td><td>all personal operations</td><td>No personal data.</td><td>A built-in sample calendar, sample notes and a sample bank history for trying things.</td></tr>
                </tbody>
              </table>
            </div>
            <p className="small muted">The consent window accepts files of up to 4 MB.</p>

            <h3>Company connectors</h3>
            <p>Added on the app's page in the console.</p>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Connector</th><th>Used by</th><th>What Relay stores</th><th>Notes</th></tr></thead>
                <tbody>
                  <tr><td><b>Postgres</b></td><td><code>check</code>, <code>aggregate</code></td><td>The connection string.</td><td>Registered SELECT queries only, values passed as parameters, each run in a read-only transaction. Use a read-only database user as well. The host must be a public host name; IP addresses and private network names are refused.</td></tr>
                  <tr><td><b>REST / JSON API</b></td><td><code>check</code></td><td>The base address and one optional auth header.</td><td>https only. GET requests to the registered path. Response up to 1 MB, 8 seconds, redirects are not followed.</td></tr>
                  <tr><td><b>Sample tables</b> (<code>sample</code>)</td><td><code>check</code>, <code>aggregate</code></td><td>Nothing.</td><td>Two built-in demo tables, <code>demo_orders</code> and <code>demo_customers</code>.</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* ---------- errors ---------- */}
          <section className="flow" id="errors">
            <h2>Error codes</h2>
            <p>Branch on <code>error.code</code>. Messages are written for people and may change. Console forms show the message only.</p>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Code</th><th>HTTP</th><th>When</th></tr></thead>
                <tbody>
                  {ERRORS.map(([code, status, text]) => (<tr key={code}><td><code>{code}</code></td><td className="nowrap">{status}</td><td>{text}</td></tr>))}
                </tbody>
              </table>
            </div>
            <p className="small muted">A grant that was revoked, expired or changed needs a new approval: <code>grant_revoked</code>, <code>grant_expired</code>, <code>not_in_grant</code>, <code>definition_changed</code>, <code>operation_not_granted</code>.</p>
          </section>

          {/* ---------- limits ---------- */}
          <section className="flow" id="limits">
            <h2>Limits</h2>
            <h3>Disclosure budgets, from the contracts</h3>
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
            <ul>
              <li>Budgets are counted per person, per app and per operation, so a new approval by the same person does not reset them. The 30-day period starts when the person first appears for the app. In company mode the budget is per policy grant.</li>
              <li>The budget is charged before data is read. A request that then fails in fetch or compute still counts.</li>
              <li>Time windows for stored answers follow the UTC clock: a 24-hour window is one UTC day, a 1-hour window is one clock hour.</li>
            </ul>

            <h3>Sizes and counts</h3>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Thing</th><th>Limit</th></tr></thead>
                <tbody>
                  <tr><td>Request body</td><td>200,000 characters. Configuration: 400,000. Source upload: 4,200,000.</td></tr>
                  <tr><td>Link token</td><td>30 minutes, one use, 1 to 5 IDs per section.</td></tr>
                  <tr><td>Grant lifetime</td><td>Person: 1, 7, 30 or 90 days. Policy grant: 1 to 365 days, default 90.</td></tr>
                  <tr><td>Origins per app</td><td>10</td></tr>
                  <tr><td>Subject ID</td><td>120 characters</td></tr>
                  <tr><td>Definitions</td><td>30 per section. Candidate set: 3 to 20 items. Check: 1 to 15 conditions with at most 14 different fail codes, up to 4 parameters. Total: 2 to 7 boundaries. Profile form: 1 to 8 attributes with 2 to 12 options.</td></tr>
                  <tr><td>Sources per person and app</td><td>12</td></tr>
                  <tr><td><code>find_slots</code></td><td>Start date from today to 60 days ahead. Window 3, 7 or 14 days. Slots of 30, 45 or 60 minutes on a 30-minute grid between 08:00 and 20:00 in the person's time zone. No slot starts within two hours from now. Up to 3 slots. Weekdays only unless <code>days</code> is <code>all</code>.</td></tr>
                  <tr><td><code>rank_options</code></td><td><code>top_k</code> from 1 to 3.</td></tr>
                  <tr><td>Agent tokens</td><td>One per grant.</td></tr>
                  <tr><td>Console session</td><td>14 days.</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* ---------- self-hosting ---------- */}
          <section className="flow" id="self-hosting">
            <h2>Self-hosting</h2>
            <p>Relay is one Next.js application. You need Node.js 22.12 or newer; the test runner sets that minimum.</p>
            <h3>Run it locally</h3>
            <Code>{S.local}</Code>
            <ul>
              <li>With no <code>DATABASE_URL</code>, Relay uses an embedded Postgres-compatible database stored in <code>./.relay-data</code>.</li>
              <li>With no <code>RELAY_MASTER_KEY</code>, a fixed development key is used. It is not secret. Do not put real data into a development server.</li>
              <li>With no <code>SIGNUP_CODE</code>, the sign-up code is <code>relay-dev</code>.</li>
              <li>The five demo apps and their sample tables are created on first use.</li>
            </ul>

            <h3>Environment variables</h3>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Variable</th><th>Purpose</th><th>In production</th></tr></thead>
                <tbody>
                  <tr><td><code>RELAY_MASTER_KEY</code></td><td>64 hex characters. Wraps the keys that encrypt stored sources. Generate with <code>openssl rand -hex 32</code>.</td><td>Required. Relay does not run without it. Keep it stable and backed up: sources encrypted under it cannot be read without it.</td></tr>
                  <tr><td><code>DATABASE_URL</code></td><td>Postgres connection string.</td><td>Use Postgres. Tables are created on first connection.</td></tr>
                  <tr><td><code>APP_URL</code></td><td>Public address of the deployment. Used in consent links, receipts links, the MCP address and the Google redirect.</td><td>Set it to your https address.</td></tr>
                  <tr><td><code>SIGNUP_CODE</code></td><td>The code a new client needs to create a console account.</td><td>Without it nobody can create an account.</td></tr>
                  <tr><td><code>ANTHROPIC_API_KEY</code></td><td>Key for the AI model used by <code>rank_options</code> and profile suggestions.</td><td>Optional. Without a key these run on rules.</td></tr>
                  <tr><td><code>RELAY_MODEL</code></td><td>Model name. Default <code>claude-haiku-5-5</code>.</td><td>Optional.</td></tr>
                  <tr><td><code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code></td><td>Turn on Google Calendar sign-in, limited to free/busy.</td><td>Optional. Register <code>APP_URL/api/oauth/google/callback</code> as the redirect address at Google.</td></tr>
                </tbody>
              </table>
            </div>
            <p className="small muted">
              Also read by the code: <code>RELAY_LLM=off</code> turns the model off even when a key is set, <code>RELAY_LLM_BASE_URL</code> points model calls at another address,
              and <code>RELAY_DATA_DIR</code> moves the embedded database.
            </p>

            <h3>Production notes</h3>
            <ul>
              <li>Serve Relay over https on its own origin. The consent, receipts and console pages send headers that forbid framing and caching.</li>
              <li>Relay only calls public https hosts on behalf of people and companies. Addresses that point into a private network are refused.</li>
              <li>Billing, email receipts and OAuth for MCP are not built. See <Link href="/trust">Trust</Link> for the full list of limits.</li>
            </ul>
          </section>
        </div>
      </div>
    </Site>
  );
}
