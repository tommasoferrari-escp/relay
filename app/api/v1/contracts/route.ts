import { CONTRACTS, contractHash } from "@/lib/contracts";
import { json } from "@/lib/http";

/** The public catalogue: every operation and the exact contract it is held to. */
export function GET() {
  return json({ contracts: Object.values(CONTRACTS).map((c) => ({ ...c, hash: contractHash(c.operation) })) });
}
