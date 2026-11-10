/** What Relay's public API returns for one operation call. */
export type Run<T = unknown> = {
  result: T;
  receipt_id: string;
  cached: boolean;
  contract: { operation: string; version: string; hash: string };
  budget: { bits_left: number; calls_left: number; resets_at: string };
};

/** The parts of a published contract the demo pages show. Built on the server, passed down as plain data. */
export type ContractInfo = {
  operation: string;
  title: string;
  gets: string;
  never_sees: string;
  never_released: string[];
  bits_per_30_days: number;
  calls_per_30_days: number;
};

export type Range = { bucket: number; from: number | null; to: number | null };
