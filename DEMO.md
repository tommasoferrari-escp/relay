# Relay demo script (about 9 minutes)

Run it from the hosted site, or locally with `npm run dev` and http://localhost:3210. Use a normal browser window so the consent window can open as a pop-up.

| # | Time | Where | What to do | What to say |
|---|------|-------|------------|-------------|
| 1 | 0:30 | `/` | Show the top of the page, then the row of AI tool names. | Relay is a layer between data and the software that wants to use it. The use we lead with: AI tools on a company's own data. They get answers, not access. |
| 2 | 1:00 | `/demo/ai` | Press **What needs my attention this week?**, then **Email me the list of at-risk customers.** | Lena asks her AI tool. The tool asks Relay two registered questions and gets a range and a refusal to give a number for a tiny group. The third request is refused: Northwind never allowed it. The tool's wording is scripted; the Relay calls are real. |
| 3 | 1:15 | `/demo/support` | Pick **NW-1007**, press **Ask Relay**. Then **Run the two totals**. | The shop holds the data and sets the policy. The AI tool gets yes or no with a reason. Note the order note with an instruction aimed at AI agents: the tool never saw it. The Iceland total is held back because the group is too small. |
| 4 | 1:00 | `/console`, an app, **Sources** | Show a connected source and its ready-made questions. Tick one and add it. | A company connects its data sources once: a database, an API, an MCP server or a listed tool. No connector has run with a real account yet. |
| 5 | 1:00 | **AI tools** | Show two AI tools, each with its own address, questions and limit. Optional: add the address to Claude Code and ask "Is order NW-1003 refundable?" | Each AI tool gets its own address over MCP and only the questions ticked for it. Claude, ChatGPT, Codex or Grok are examples of tools that speak MCP. |
| 6 | 0:30 | **Log** | Show the latest events. | One log of which tool asked what and what was released. This is the monitoring side. |
| 7 | 1:30 | `/demo/booking` | Press **Find times that suit me**. In the Relay window choose **Use a sample calendar**, then **Allow**. | The same layer has other uses. Here a person approves instead of a company. The tutoring site asked one question. The person approved it without creating an account. The site got three time slots and nothing else. |
| 8 | 0:30 | same page | Point at **What Luma Tutoring received** and **What stayed inside Relay**. | This is the whole product in one picture: the exact result on the left, everything that never left on the right, and the budget that limits how much the app can ever learn. |
| 9 | 0:45 | receipts link from the Relay window | Open it. Show the activity list, then press **Revoke**. | The person sees every operation and what was released, sealed in a log that shows tampering. One click stops access. |
| 10 | 1:00 | `/demo/loan` | Press **Start my pre-check**, choose **Use sample notes**, set one answer to **Don't share**, then **Allow**. | Today a borrower emails payslips and a work contract to a broker. Here Relay suggests five facts from the documents, and the person decides fact by fact what is shared. Relay does not verify them: it is a pre-check. |
| 11 | 0:30 | `/trust` | Show the attack-test table and the limits. | We publish what we test and what we do not protect against. This is a first version without an outside security review. |

## If something goes wrong
- **The Relay window does not open:** the browser blocked the pop-up. Press the button again; Relay then opens as a full page and sends you back afterwards.
- **"Budget used up":** the person's monthly budget for that app is spent. Press **Start over** on the demo, or use another browser profile.
- **The hosted site is down:** run locally with `npm run dev`.

## Other use cases to mention
- `/demo/rent`: a rental site checks "income at least three times the rent" from one income range, never payslips or statements.
- `/demo/insurance`: a comparison site ranks its own eight health tariffs for the person and receives only the top three IDs, no diagnoses.

## Prices, if asked
Planned, nobody is charged yet: pay as you go at EUR 0.10 a request (first 100 a month free); Business at EUR 499 a month with 10,000 requests, then EUR 0.04 each; Enterprise with a free 8-week pilot, then a yearly contract from EUR 18,000.
