import { CONTRACTS } from "@/lib/contracts";
import type { ContractInfo } from "./types";

/** Server only: pick the display fields of one contract. */
export function contractInfo(operation: string): ContractInfo {
  const c = CONTRACTS[operation];
  if (!c) throw new Error(`unknown contract ${operation}`);
  return {
    operation: c.operation,
    title: c.title,
    gets: c.consent.gets,
    never_sees: c.consent.never_sees,
    never_released: [...c.never_released],
    bits_per_30_days: c.disclosure.bits_per_30_days,
    calls_per_30_days: c.disclosure.calls_per_30_days,
  };
}
