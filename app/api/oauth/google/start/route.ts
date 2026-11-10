import { getLinkToken } from "@/lib/apps";
import { newId, seal } from "@/lib/crypto";
import { q } from "@/lib/db";
import { ensureDevice } from "@/lib/device";
import { appUrl, googleConfig } from "@/lib/env";
import { bad } from "@/lib/errors";
import { route } from "@/lib/http";
import { GOOGLE_SCOPE } from "@/lib/sources/calendar";

/** Opens Google's own sign-in page as a top-level page. Relay asks for the free/busy permission only. */
export const GET = route(async (req: Request) => {
  const g = googleConfig();
  if (!g.enabled) throw bad("google_not_configured", "Google Calendar is not configured on this deployment");
  const token = new URL(req.url).searchParams.get("token") ?? "";
  await getLinkToken(token);
  const state = newId("st");
  await q("insert into oauth_states (id, link_token, provider, created_at) values ($1,$2,'google',$3)", [state, JSON.stringify(seal(token, state)), Date.now()]);
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.search = new URLSearchParams({ client_id: g.clientId, redirect_uri: `${appUrl()}/api/oauth/google/callback`, response_type: "code", scope: GOOGLE_SCOPE, access_type: "offline", prompt: "consent", state }).toString();
  // Make sure this browser has its device id before it leaves for Google, so the calendar is tied to it on return.
  return new Response(null, { status: 302, headers: { location: u.toString(), ...ensureDevice(req).setCookie } });
});
