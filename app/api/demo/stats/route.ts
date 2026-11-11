import { one } from "@/lib/db";
import { DEMO, ensureDemo } from "@/lib/demo";
import { json, route } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Public counters for the demo apps only: how many answers were released and how many requests were refused. No personal data. */
export const GET = route(async () => {
  await ensureDemo();
  // The ids are fixed constants from lib/demo.ts, never input.
  const list = Object.values(DEMO).map((id) => `'${id}'`).join(", ");
  const row = await one<{ released: number; refused: number }>(
    `select count(*) filter (where type = 'operation.released')::int as released,
            count(*) filter (where type = 'operation.refused')::int as refused
       from events where app_id in (${list})`);
  return json({ answers: row?.released ?? 0, refused: row?.refused ?? 0, records_handed_over: 0 }, 200, { "Cache-Control": "public, max-age=5" });
});
