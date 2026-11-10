import { one } from "@/lib/db";
import { ensureDemo } from "@/lib/demo";
import { llmConfig, googleConfig } from "@/lib/env";
import { json, route } from "@/lib/http";

export const GET = route(async () => {
  await ensureDemo();
  const row = await one<{ n: number }>("select count(*)::int as n from apps");
  return json({ ok: true, apps: row?.n ?? 0, ai: llmConfig().enabled ? "model" : "rules", google_calendar: googleConfig().enabled });
});
