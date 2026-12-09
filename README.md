# Relay

**Give AI tools and apps answers, not access.**

Relay is a layer between data and the software that wants to use it. It has many uses. The one we lead with: a company connects its tools, databases, APIs and MCP servers once, and plugs in the AI tools it chooses over MCP (Claude, ChatGPT, Codex, Grok or its own client; these are examples, not tested integrations). Relay decides which agent may ask which registered question, releases only the minimum necessary, and keeps a log. An agent never receives the records.

```
 THE COMPANY'S TOOLS               RELAY                            AI TOOLS AND APPS      

 shop, CRM, HR tool  ┐   ┌──────────────────────────────────┐   ┌  support agent  (MCP)
 database            │   │ 1 Check    grant + contract      │   │
 REST API            ├──▶│ 2 Fetch    only what is needed   │──▶├  sales agent    (MCP)
 MCP server          │   │ 3 Compute  rules / isolated model│   │
 a person's sources  ┘   │ 4 Release  must fit the contract │   └  an app         (REST API)
                         ├──────────────────────────────────┤
                         │ disclosure budget                │      { "answer": true,
                         │ audit log and receipts           │        "reason": "ok" }
                         └──────────────────────────────────┘
```

How it works: an agent asks Relay to run a registered operation. Relay checks the grant, fetches only what the operation needs, computes privately (rules, or an isolated AI model with no tools), and releases a result only if it fits a fixed public contract and a disclosure budget.

Two modes run on the same engine:

- **Company mode (the main one).** A company puts data it already holds behind the boundary and sets the policy itself: which questions exist, and which agent may ask. Its AI agents, vendors and its customers' assistants get only results.
- **Personal mode.** A person connects their own calendar, bank or documents and approves each app in a consent window. They need no Relay account. They get a private receipts page that shows every operation and lets them revoke.

**Who it is for.** First, companies that put AI tools on their own data and want to control what is passed on. The buyer is the operations or IT lead, and adoption is meant to be self-serve. The other uses stay fully supported: apps that ask people for their own data (booking, loans, renting, insurance), and vendors or partners that need one answer from a company.

**What Relay sells.** Control, not saved integration time: one place that decides what each agent may learn. Connecting tools once for many agents is not new; existing integration hubs do it. Releasing only the minimum necessary is what Relay adds.

None of this positioning has been tested with customers yet. See "Status and limits".

## Quick start (local)

You need Node.js 22.12 or newer.

```bash
npm install
cp .env.example .env.local   # optional: every value has a development default
npm run dev                  # http://localhost:3210
```

Then:

1. Open `http://localhost:3210/demo/ai` for a company's AI tool (and `/demo/support` for a support agent), then the four personal demos at `/use-cases`. Sample data is built in.
2. Open `http://localhost:3210/console`, create an account with the sign-up code `relay-dev`, and create an app ("Your company decides" for a company and its agents).
3. Follow the quickstarts at `http://localhost:3210/docs`.

Locally Relay uses an embedded database in `./.relay-data` and a fixed development key that is not secret. Do not put real data into a development server.

For production set `RELAY_MASTER_KEY` (required), `DATABASE_URL` (Postgres), `APP_URL` and `SIGNUP_CODE`. See `.env.example` and the self-hosting section of the docs.

## The operations

Each operation is held to a public contract in `contracts/`. The contract fixes the input, the only shape a result may have, and how much a result can reveal.

| Operation | What is released | Mode | Computed by |
| --- | --- | --- | --- |
| `find_slots` | Up to 3 free time slots from a person's calendar | Personal | Rules |
| `rank_options` | The top 1 to 3 IDs from a list of options the app registered in advance. No scores, no reasons | Personal | An isolated AI model, then a check. Rules when no model key is set |
| `check` | Yes or no to a registered question about a record, plus a reason code | Company | Rules |
| `aggregate` | One registered total as a coarse range | Personal and company | Rules |
| `lookup` | Up to five listed fields of one record: a day, a number, yes or no, or a word the company listed. No free text. **Off by default**; each company switches it on for itself | Company | Rules |
| `profile` | Facts the person reviewed and ticked one by one, each a choice from a registered list | Personal | A suggestion by AI or rules, then the person decides |

Bounded disclosure: each answer is charged in bits to a 30-day budget, per person, per app and per operation. The numbers are in the contracts and on the `/contracts` page.

## Connectors

Personal sources, added by the person in the consent window:

- Calendar file upload (`.ics`)
- Live calendar address (private feeds from Google Calendar, Outlook, iCloud, Proton Calendar, Fastmail, Cal.com and Zoho)
- Google Calendar sign-in, limited to free/busy (when the deployment has Google credentials)
- Outlook calendar sign-in, limited to times and free/busy (when the deployment has Microsoft credentials)
- Bank sign-in through Enable Banking (when the deployment has its application id and key)
- Stripe revenue, with the person's own restricted read-only key (when the app offers it)
- GitHub work summary, read once and reduced to counts (when the app offers it and the deployment has GitHub credentials)
- Document upload (text files)
- Bank export upload (CSV)
- Built-in sample data for trying things

Company connectors, added in the console:

- Postgres (registered read-only queries with parameters)
- REST / JSON API
- Stripe (one object by id, restricted key only)
- HubSpot (one record by id or unique property)
- MCP server (one registered tool per check)
- A tool from the list, with a read key (one record by id per check). 50 tools:
  - Payments and billing: Mollie, GoCardless, Paddle, Chargebee, Lemon Squeezy, Square, PayPal
  - Shops and shipping: Shopify, BigCommerce, Sendcloud, EasyPost, Shippo, ShipStation
  - Support: Zendesk, Freshdesk, Intercom, Front, Gorgias, Kustomer
  - Sales and marketing: Pipedrive, Close, Attio, Copper, Freshsales, Klaviyo, Brevo, Mailchimp, ActiveCampaign, Customer.io
  - People and payroll: BambooHR, Factorial, Deel, Personio
  - Accounting and banking: Lexware Office, sevDesk, Moneybird, Pennylane, Holded, Qonto, Wise
  - Tables and work: Airtable, Baserow, NocoDB, Coda, Asana, ClickUp, Jira, GitLab, Calendly, Cal.com
- Built-in sample tables

## Interfaces

- **REST API** under `/api/v1` for your server
- **Browser SDK** at `/sdk/relay.js`: `Relay.open({ linkToken })` opens the consent window
- **MCP server** at `/api/mcp` for AI agents, with a bearer token bound to one grant. Each company agent also has its own address, `/api/mcp/<agent id>`
- **Console** at `/console` for developers
- **Demos** at `/demo`

## Tests

```bash
npm test            # all tests, on an in-memory database
npm run redteam     # only the attack tests in tests/attacks
npm run typecheck   # tsc --noEmit
```

The attack tests try to get something past the boundary. A version is meant to ship only when all of them pass.

## Project layout

```
app/                 pages and API routes (Next.js App Router)
  api/v1/            the REST API: link tokens, operations, grants, receipts, config, contracts
  api/mcp/           the MCP endpoint for agents
  api/connect/       endpoints used by the consent window
  api/r/             endpoints used by the receipts page
  connect/           the consent window
  r/                 the person's receipts page
  console/           the developer console
  demo/              the five demo apps
  contracts/ trust/ docs/   public pages
contracts/           the six operation contracts as JSON
lib/
  engine.ts          the pipeline: check, budget, fetch, compute, release, record
  contracts.ts       loads the contracts and validates inputs and outputs
  config.ts          validation of candidate sets, checks, totals and profile forms
  ops/               one file per operation
  sources/           calendar, documents, bank exports, company connectors, tool presets
  ledger.ts          the disclosure budget and stored answers
  audit.ts           the hash-chained log
  apps.ts            accounts, apps, link tokens, grants, agent tokens
  agents.ts          a company's agents: questions, address, token, budget identity
  mcp.ts             the MCP server
  crypto.ts          hashing and envelope encryption
public/sdk/relay.js  the browser SDK (Apache-2.0)
tests/               tests; tests/attacks holds the attack tests
```

## Status and limits

This is a first version. It has had no outside security review. Billing is not built in. No customer has used it: leading with AI tools on company data was decided in December 2026 and is not validated yet.

Planned prices (nobody is charged yet): pay as you go at EUR 0.10 a request with the first 100 a month free; Business at EUR 499 a month with 10,000 requests included and EUR 0.04 per extra request; Enterprise with a free 8-week pilot, then a yearly contract from EUR 18,000.

Ideas for later, not built: actions by AI tools within fixed limits, and access set per employee inside a company.

What holds today:

- Answers, not access: apps and agents get results in a fixed shape.
- A company can register checks and totals, connect its tools, and add up to 10 AI agents. For each agent it ticks the questions that agent may ask; the agent gets its own MCP address and token. One log shows which agent asked what and what was released.
- An agent's budget is counted per agent. New questions, a new token, or removing and adding the agent again do not reset it.
- Bounded disclosure: each app can learn only this much, per person, per 30 days. The budget is counted per person, per app and per operation, so approving again does not reset it.
- Your app never holds raw data, tokens or credentials.
- The code is open. Every release and refusal is written to a hash-chained log, and each result has a receipt.

What does not hold, stated plainly:

- Relay itself can technically read tokens and data until it runs on attested servers. Attested servers are planned, not built.
- Hidden instructions in data can still nudge a ranking inside the allowed outputs.
- Two apps or two agents that pool their results can learn more than either alone.
- Each agent has its own budget, so a company with several agents can learn more in total than one agent alone. The number of agents is capped at 10 per company, and a removed agent keeps its place for 30 days. Agents are managed in the console only; there is no REST route to add one.
- Field lookups (`lookup`) change what "answers, not access" means: with the switch on, an agent receives field values, and the log stores them. The switch is off by default and console-only. The rule and its limits (64 bits per answer, 2,000 calls and 40,000 bits per agent per 30 days) have not been reviewed by a second person, and there is no text type on purpose.
- A standing permission created before agents existed (the support demo uses one) still has a budget of its own.
- Uploaded files (calendar, documents, bank exports) are stored encrypted after being reduced to what operations need. Calendars are reduced to timing, bank exports to date, amount and category. Document text is kept, because ranking needs it. Live sources store only an encrypted address, token or session id, and GitHub stores no token at all. How far the live connectors are proven: the MCP connector listed tools on four public MCP servers and read a result from one (12 November 2026). 36 of the 50 listed tools refused a made-up key at the address and in the key format Relay uses, which confirms those two things and nothing more. 36 of the 50 were also compared with the API description the tool itself publishes (OpenAPI): the paths, the way the key is sent and the place of the record agree. Nine tools publish no such description, and five did not match in full or come from a source that could not be confirmed as the vendor's. No connector has been run with a real account yet; all are tested against stand-ins that answer in the documented shape. The list is in `lib/sources/preset-list.ts`, with a `proof` mark and, where compared, a `spec` link on each tool.
- AI operations call the configured model provider and send the person's document text in that call. Without a key they run on rules.
- Reproducible container builds, email receipts and OAuth sign-in for MCP are not built. Agents use a bearer token bound to one grant.
- Using Relay does not take you out of data protection law, and your responsibility does not move to Relay.

Security reports: see [SECURITY.md](SECURITY.md).

## Licence

Relay core is licensed under the GNU Affero General Public License v3.0 only. The browser SDK in `public/sdk` is licensed under Apache-2.0. See [LICENSE](LICENSE).
