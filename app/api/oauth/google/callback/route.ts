import { addConnection, getLinkToken, ownerOfSubject } from "@/lib/apps";
import { deviceFromRequest } from "@/lib/device";
import { appendEvent, subjectChain } from "@/lib/audit";
import { open } from "@/lib/crypto";
import { one, q } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { bad } from "@/lib/errors";
import { route } from "@/lib/http";
import { googleExchange } from "@/lib/sources/calendar";

export const GET = route(async (req: Request) => {
  const p = new URL(req.url).searchParams;
  const state = p.get("state") ?? "";
  const row = await one<{ link_token: string; created_at: number }>("delete from oauth_states where id = $1 returning link_token, created_at", [state]);
  if (!row || Date.now() - row.created_at > 15 * 60_000) throw bad("invalid_state", "This sign-in attempt has expired. Start again from the app.");
  const token = open(JSON.parse(row.link_token), state);
  const lt = await getLinkToken(token);
  const back = `${appUrl()}/connect/${token}`;
  const code = p.get("code");
  if (!code) return Response.redirect(`${back}?notice=google_cancelled`, 302);
  const device = deviceFromRequest(req);
  if (!device) throw bad("invalid_state", "This sign-in attempt came from a different browser. Start again from the app.");
  const refresh = await googleExchange(code, `${appUrl()}/api/oauth/google/callback`);
  const con = await addConnection(ownerOfSubject(lt.subject_id), "calendar_google", "Google Calendar (busy times only)", refresh, { device });
  await appendEvent({ chain: subjectChain(lt.subject_id), type: "source.connected", app_id: lt.app_id, detail: { kind: con.kind, label: con.label } });
  return Response.redirect(back, 302);
});
