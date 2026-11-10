# Security policy

Relay is a boundary for personal data, so security reports matter a lot to us. This file says how to report a problem, what is in scope, and which limits are already known.

## How to report a vulnerability

Report privately. Do not open a public issue, pull request or discussion for a security problem.

- Security contact: to be published before public launch.
- Until then, contact the maintainers directly and privately.

Please include:

1. What you found and which part is affected (file, endpoint or page).
2. Steps to reproduce it, ideally against a local instance (`npm run dev`).
3. What an attacker could gain.

Please test against your own local instance or your own account. Do not access, change or delete other people's data, and do not run tests that degrade a shared deployment.

We will confirm that we received your report, tell you what we found, and credit you in the fix if you want that. There is no bug bounty at this stage.

## In scope

- Getting data past the boundary: any result that carries more than the operation's contract allows.
- Running an operation without a valid grant, under another app's grant, or after a grant was revoked or expired.
- Getting around the disclosure budget, the per-answer limit or the "same question, same answer" rule.
- Swapping a definition after consent without the pinned hash catching it.
- Reading or changing another app's or another person's grants, sources, receipts or log.
- Breaking the audit log: editing or removing an entry without the chain check noticing.
- Problems in the consent window, the receipts page, the console, the browser SDK or the MCP endpoint, such as cross-origin message handling, framing, or token handling.
- Making Relay call hosts it should not call (server-side request forgery) through calendar addresses or company connectors.
- Reading stored secrets without the master key.

## Out of scope

- Findings that need access to the server, its environment variables or its database. See the first known limit below.
- Denial of service by volume.
- The built-in sample data and demo apps, unless the problem also affects real apps.
- Reports from automated scanners without a working example.

## Known limits

These are known and stated publicly. You do not need to report them. Ideas for reducing them are welcome.

- **Relay itself can technically read tokens and data.** The master key lives in the server's environment, so whoever operates a deployment can decrypt what it stores. This stays true until Relay runs on attested servers, which is planned and not built.
- **No outside security review yet.** This is a first version.
- **Hidden instructions in data can still nudge a ranking.** `rank_options` uses an AI model with no tools, and the result must be a valid selection of registered options. Text inside a person's documents can still influence which valid selection comes out.
- **Results can be combined.** Two apps that pool their results can learn more than either alone. The budget follows a person within one app; it does not span apps.
- **Stored data.** Uploaded files (calendar, documents, bank exports) are stored encrypted after being reduced to what operations need: calendars to timing, bank exports to date, amount and category, documents to their text. Live sources store only an encrypted address or token.
- **The audit log is in Relay's own database.** Entries are sealed with a key that is not in the database, and the newest position is kept in a separately sealed record, so edits, removals, re-sealing and a cut-off tail are detected. Putting the whole log and its head back to an earlier saved state is not detected, because the latest seal is not yet published anywhere outside Relay.
- **Released results are kept in the log and the answer store in plain form**, so that receipts can show them and repeated questions get the same answer.
- **AI operations call the configured model provider.** The person's document text is sent in that call. Without a model key these operations run on rules.
- **The source fingerprint does not prove what a server runs.** It is a hash of the source tree that anyone can recompute. Reproducible container builds are not built.
- **Agents authenticate with a bearer token bound to one grant.** OAuth sign-in for MCP is not built.
- **Receipts are reached through a private link.** Anyone who has the link can open the page. Email receipts are not built.
