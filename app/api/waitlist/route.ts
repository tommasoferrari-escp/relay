import { q } from "@/lib/db";
import { bad } from "@/lib/errors";
import { assertSameOrigin, body, json, route } from "@/lib/http";
import { HOUR, clientIp, limit } from "@/lib/rate";

/** Add an email address to the waiting list. Stores the address, where it was entered and when. Nothing else. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  await limit(`waitlist:${clientIp(req)}`, 10, HOUR, "Too many sign-ups from this network. Try again later.");
  const b = await body(req, 2_000);
  const email = String(b.email ?? "").trim().toLowerCase();
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw bad("invalid_email", "That does not look like an email address");
  const source = String(b.source ?? "").slice(0, 40);
  await q("insert into waitlist (email, source, created_at) values ($1,$2,$3) on conflict (email) do nothing", [email, source, Date.now()]);
  return json({ ok: true });
});
