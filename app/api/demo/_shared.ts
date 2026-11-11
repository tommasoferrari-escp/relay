import { DEMO } from "@/lib/demo";
import { RelayApiError } from "@/lib/demo-client";
import { RelayError } from "@/lib/errors";
import { json } from "@/lib/http";

/** A problem the demo backend found itself, before or after talking to Relay. */
export class DemoError extends Error {
  constructor(public code: string, public status: number, message: string) { super(message); }
}
export const invalid = (message: string, code = "invalid_request") => new DemoError(code, 400, message);

/** Wrap a demo route so every failure becomes `{ error: { code, message } }` with a sensible status. */
export function handle<C>(fn: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof DemoError || e instanceof RelayError) return json({ error: { code: e.code, message: e.message } }, e.status);
      if (e instanceof RelayApiError) return json({ error: { code: e.code, message: e.message } }, e.status >= 400 && e.status < 600 ? e.status : 502);
      console.error("[demo] unexpected error", e);
      if (e instanceof TypeError) return json({ error: { code: "relay_unreachable", message: "The demo could not reach Relay. Check that the server is running, then try again." } }, 502);
      return json({ error: { code: "internal_error", message: "Something went wrong in the demo. Try again." } }, 500);
    }
  };
}

/** The one total Hausly asks for, the one tariff list Tarifa ranks, and Kredito's one form. */
export const RENT_TOTAL = "income";
export const TARIFF_SET = "health-tariffs";
export const LOAN_FORM = "loan-precheck";
export const SUPPORT_CHECKS = ["order-refundable", "order-cancellable", "needs-manager"] as const;
export const SUPPORT_TOTALS = ["at-risk-customers", "iceland-customers"] as const;

/**
 * The four demos where a person approves. The app id, the operation, the scope and the page are fixed here, never taken from the browser.
 * The slugs are the internal names of the demo apps: `trips` is Tarifa, `coach` is Hausly, `assistant` is Kredito.
 */
const PERSONAL = {
  booking: { appId: DEMO.booking, operation: "find_slots", scope: {}, page: "/demo/booking" },
  trips: { appId: DEMO.trips, operation: "rank_options", scope: { candidate_sets: [TARIFF_SET] }, page: "/demo/insurance" },
  coach: { appId: DEMO.coach, operation: "aggregate", scope: { aggregates: [RENT_TOTAL] }, page: "/demo/rent" },
  assistant: { appId: DEMO.assistant, operation: "profile", scope: { profiles: [LOAN_FORM] }, page: "/demo/loan" },
} as const;
export type PersonalSlug = keyof typeof PERSONAL;

export function personalDemo(slug: string) {
  if (!Object.prototype.hasOwnProperty.call(PERSONAL, slug)) throw new DemoError("unknown_demo", 404, "There is no demo with that name");
  return { slug: slug as PersonalSlug, ...PERSONAL[slug as PersonalSlug] };
}

export function grantIdOf(v: unknown): string {
  if (typeof v !== "string" || !/^gr_[A-Za-z0-9_-]{8,60}$/.test(v)) throw invalid("grant_id is missing or malformed", "invalid_grant_id");
  return v;
}
export function subjectOf(v: unknown): string {
  if (typeof v !== "string" || !/^[A-Za-z0-9_-]{8,80}$/.test(v)) throw invalid("subject must be 8 to 80 letters, digits, - or _", "invalid_subject");
  return v;
}
export function originOf(v: unknown): string {
  if (typeof v !== "string" || v.length > 200) throw invalid("origin must be the web address of the page", "invalid_origin");
  let u: URL;
  try { u = new URL(v); } catch { throw invalid("origin must be the web address of the page", "invalid_origin"); }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw invalid("origin must start with http or https", "invalid_origin");
  return u.origin;
}
