# Relay demo script (about 7 minutes)

Run it from the hosted site, or locally with `npm run dev` and http://localhost:3210. Use a normal browser window so the consent window can open as a pop-up.

| # | Time | Where | What to do | What to say |
|---|------|-------|------------|-------------|
| 1 | 0:30 | `/` | Scroll to the boundary diagram. | Agents are useful only with personal data, and most people and security teams will not hand it over raw. Relay gives them answers, not access. |
| 2 | 1:30 | `/demo/booking` | Press **Find times that suit me**. In the Relay window choose **Use a sample calendar**, then **Allow**. | The tutoring site asked one question. The person approved it without creating an account. The site got three time slots and nothing else. |
| 3 | 0:30 | same page | Point at **What Luma Tutoring received** and **What stayed inside Relay**. | This is the whole product in one picture: the exact result on the left, everything that never left on the right, and the budget that limits how much the app can ever learn. |
| 4 | 0:45 | receipts link from the Relay window | Open it. Show the activity list, then press **Revoke**. | The person sees every operation and what was released, sealed in a log that shows tampering. One click stops access. |
| 5 | 1:00 | `/demo/loan` | Press **Start my pre-check**, choose **Use sample notes**, set one answer to **Don't share**, then **Allow**. | Today a borrower emails payslips and a work contract to a broker. Here Relay suggests five facts from the documents, and the person decides fact by fact what is shared. Relay does not verify them: it is a pre-check. |
| 6 | 1:15 | `/demo/support` | Pick **NW-1007**, press **Ask Relay**. Then **Run the two totals**. | Company mode: the shop already holds the data and sets the policy. The agent gets yes or no with a reason. Note the order note with an instruction aimed at AI agents: the agent never saw it. The Iceland total is held back because the group is too small. |
| 7 | 0:45 | `/demo/support` | Press **Create an agent token**, show the command. Optional: run it and ask Claude Code "Is order NW-1003 refundable?" | Any AI agent can use the same operations through MCP. The token works for this one grant only. |
| 8 | 0:45 | `/console` | Open an app. Show registered definitions, the test bench and the activity table. | This is what a customer gets: register what may be asked, connect a database or API, and watch every call. |
| 9 | 0:30 | `/trust` | Show the attack-test table and the limits. | We publish what we test and what we do not protect against. This is a first version without an outside security review. |

## If something goes wrong
- **The Relay window does not open:** the browser blocked the pop-up. Press the button again; Relay then opens as a full page and sends you back afterwards.
- **"Budget used up":** the person's monthly budget for that app is spent. Press **Start over** on the demo, or use another browser profile.
- **The hosted site is down:** run locally with `npm run dev`.

## Other use cases to mention
- `/demo/rent`: a rental site checks "income at least three times the rent" from one income range, never payslips or statements.
- `/demo/insurance`: a comparison site ranks its own eight health tariffs for the person and receives only the top three IDs, no diagnoses.
