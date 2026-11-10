import { appFromKey, setConfig } from "@/lib/apps";
import { defHash } from "@/lib/config";
import { bearer, body, json, route } from "@/lib/http";

const withHashes = (config: Record<string, any>) =>
  Object.fromEntries(Object.entries(config).map(([section, entries]) => [section, Object.fromEntries(Object.entries(entries as object).map(([id, def]) => [id, { hash: defHash(def), definition: def }]))]));

export const GET = route(async (req: Request) => json({ config: withHashes((await appFromKey(bearer(req))).config) }));
/** Register candidate sets, checks, totals and profile forms. People approve these exact definitions, by hash. */
export const PUT = route(async (req: Request) => {
  const app = await appFromKey(bearer(req));
  return json({ config: withHashes(await setConfig(app.id, await body(req, 400_000))) });
});
