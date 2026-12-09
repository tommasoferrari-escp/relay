import { getLinkToken } from "@/lib/apps";
import { json, route } from "@/lib/http";
import { BANK_COUNTRIES, listBanks } from "@/lib/sources/bank";

/** The banks a person can pick in one country. Only reachable from a live approval window. */
export const GET = route(async (req: Request, { params }: { params: Promise<{ token: string }> }) => {
  await getLinkToken((await params).token);
  const country = new URL(req.url).searchParams.get("country") ?? "";
  return json({ countries: BANK_COUNTRIES, banks: country ? (await listBanks(country)).map((b) => b.name) : [] });
});
