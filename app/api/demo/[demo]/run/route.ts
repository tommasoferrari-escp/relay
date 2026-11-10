import { relayApi } from "@/lib/demo-client";
import { body, json } from "@/lib/http";
import { COACH_TOTALS, type PersonalSlug, grantIdOf, handle, invalid, personalDemo } from "../../_shared";

type Ctx = { params: Promise<{ demo: string }> };

const TZ = /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/;
const FALLBACK_TZ = "Europe/Berlin";

/** Today's date (YYYY-MM-DD) in a time zone, or null when the zone is not known. */
function todayIn(timeZone: string): string | null {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    const ymd = `${get("year")}-${get("month")}-${get("day")}`;
    return /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? ymd : null;
  } catch {
    return null;
  }
}

/** Build the operation input from the few choices each demo page offers. Everything else is fixed here. */
function inputFor(slug: PersonalSlug, b: Record<string, unknown>): Record<string, unknown> {
  switch (slug) {
    case "booking": {
      if (b.slot_minutes !== 30 && b.slot_minutes !== 45 && b.slot_minutes !== 60) throw invalid("slot_minutes must be 30, 45 or 60");
      if (b.window_days !== 3 && b.window_days !== 7 && b.window_days !== 14) throw invalid("window_days must be 3, 7 or 14");
      let timezone = typeof b.timezone === "string" && b.timezone.length <= 40 && TZ.test(b.timezone) ? b.timezone : FALLBACK_TZ;
      let date_from = todayIn(timezone);
      if (!date_from) { timezone = FALLBACK_TZ; date_from = todayIn(FALLBACK_TZ); }
      if (!date_from) throw invalid("The date could not be worked out for that time zone");
      return { date_from, window_days: b.window_days, slot_minutes: b.slot_minutes, days: "weekdays", timezone };
    }
    case "trips":
      return { candidate_set: "weekend-trips", top_k: 3 };
    case "coach": {
      const id = COACH_TOTALS.find((t) => t === b.aggregate);
      if (!id) throw invalid(`aggregate must be one of: ${COACH_TOTALS.join(", ")}`);
      return { aggregate: id };
    }
    case "assistant":
      return { profile: "traveller" };
  }
}

/** Step 3 of a personal demo: run the one operation this demo app registered, under the grant the person approved. */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const demo = personalDemo((await params).demo);
  const b = await body(req, 2000);
  const grant_id = grantIdOf(b.grant_id);
  const input = inputFor(demo.slug, b);
  const run = await relayApi(demo.appId, `/operations/${demo.operation}`, { body: { grant_id, input } });
  return json({ run });
});
