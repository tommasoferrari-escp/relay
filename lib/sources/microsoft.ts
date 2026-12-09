import { microsoftConfig } from "../env";
import { bad } from "../errors";
import { callJson, form, unavailable } from "./api";
import type { Interval } from "./ics";

const LOGIN = "login.microsoftonline.com";
const GRAPH = "graph.microsoft.com";
const TOKEN_URL = `https://${LOGIN}/common/oauth2/v2.0/token`;
/** The narrowest calendar permission Microsoft offers: times and free/busy state, never the body of an event. */
export const MICROSOFT_SCOPE = "offline_access Calendars.ReadBasic";

export function microsoftAuthorizeUrl(state: string, redirectUri: string): string {
  const u = new URL(`https://${LOGIN}/common/oauth2/v2.0/authorize`);
  u.search = new URLSearchParams({ client_id: microsoftConfig().clientId, response_type: "code", response_mode: "query", redirect_uri: redirectUri, scope: MICROSOFT_SCOPE, prompt: "select_account", state }).toString();
  return u.toString();
}

export async function microsoftExchange(code: string, redirectUri: string): Promise<string> {
  const m = microsoftConfig();
  const res = await callJson(LOGIN, TOKEN_URL, form({ code, client_id: m.clientId, client_secret: m.clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code", scope: MICROSOFT_SCOPE }), "Microsoft");
  if (res.status !== 200 || typeof res.json?.refresh_token !== "string") throw bad("microsoft_failed", "Microsoft did not return access. Try connecting again.");
  return res.json.refresh_token;
}

/** Graph answers in UTC unless asked otherwise, and writes the time without a zone ("2026-11-12T09:00:00.0000000") next to its name. A time in any other zone is not guessed at. */
const utc = (t: { dateTime?: unknown; timeZone?: unknown } | undefined): number => (typeof t?.dateTime === "string" && t.timeZone === "UTC" ? Date.parse(`${t.dateTime.replace(/(\.\d{3})\d+$/, "$1")}Z`) : NaN);
/** Events the person marked as free, or working elsewhere, do not block a slot. Everything else does. */
const FREE = new Set(["free", "workingElsewhere"]);

/** Busy intervals from the person's Outlook calendar. Only start, end and the free/busy state are asked for; titles are never requested. */
export async function microsoftBusy(refreshToken: string, from: number, to: number, keep?: (next: string) => Promise<unknown>): Promise<Interval[]> {
  const m = microsoftConfig();
  if (!m.enabled) throw bad("microsoft_not_configured", "Outlook calendars are not configured on this deployment");
  const tok = await callJson(LOGIN, TOKEN_URL, form({ refresh_token: refreshToken, client_id: m.clientId, client_secret: m.clientSecret, grant_type: "refresh_token", scope: MICROSOFT_SCOPE }), "Microsoft");
  if (tok.status !== 200 || typeof tok.json?.access_token !== "string") throw bad("source_unavailable", "Outlook calendar access has expired. Connect it again.");
  // Microsoft hands out a fresh refresh token with every use. Keeping it means access lasts as long as the approval does.
  if (keep && typeof tok.json.refresh_token === "string" && tok.json.refresh_token !== refreshToken) await keep(tok.json.refresh_token).catch(() => {});
  const headers = { authorization: `Bearer ${tok.json.access_token}` };
  const first = new URL(`https://${GRAPH}/v1.0/me/calendarView`);
  first.search = new URLSearchParams({ startDateTime: new Date(from).toISOString(), endDateTime: new Date(to).toISOString(), $select: "start,end,showAs,isCancelled", $top: "200" }).toString();
  const out: Interval[] = [];
  let next: string | null = first.toString();
  for (let page = 0; next; page++) {
    if (page >= 10) throw unavailable("This calendar has more events than Relay can read in one go");
    // The link to the next page comes from Graph. callJson refuses it unless it still points at Graph itself.
    const res: { status: number; json: any } = await callJson(GRAPH, next, { headers }, "Outlook");
    if (res.status !== 200 || !Array.isArray(res.json?.value)) throw unavailable("The Outlook calendar could not be read");
    for (const e of res.json.value as { start?: { dateTime?: unknown; timeZone?: unknown }; end?: { dateTime?: unknown; timeZone?: unknown }; showAs?: unknown; isCancelled?: unknown }[]) {
      if (e.isCancelled === true || FREE.has(String(e.showAs))) continue;
      const s = utc(e.start), en = utc(e.end);
      if (isNaN(s) || isNaN(en)) throw unavailable("The Outlook calendar returned a time Relay could not read");
      if (!(en > s)) continue;
      out.push([s, en]);
    }
    next = typeof res.json["@odata.nextLink"] === "string" ? res.json["@odata.nextLink"] : null;
  }
  return out;
}
