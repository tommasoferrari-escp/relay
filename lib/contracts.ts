import Ajv, { type ValidateFunction } from "ajv";
import findSlots from "@/contracts/find_slots.json";
import rankOptions from "@/contracts/rank_options.json";
import check from "@/contracts/check.json";
import aggregate from "@/contracts/aggregate.json";
import profile from "@/contracts/profile.json";
import lookup from "@/contracts/lookup.json";
import { canonical, sha256 } from "./crypto";

export type Mode = "personal" | "company";
export type SourceKind = "calendar" | "documents" | "transactions" | "company";
export type Contract = {
  operation: string; version: string; title: string; summary: string; modes: Mode[]; compute: string; source: SourceKind;
  input: object; output: object; fixed: Record<string, unknown>;
  disclosure: { max_bits_per_call: number; calls_per_30_days: number; bits_per_30_days: number; cache_hours: number };
  never_released: string[]; consent: { gets: string; never_sees: string };
};

const ALL = [findSlots, rankOptions, check, aggregate, profile, lookup] as unknown as Contract[];
export const CONTRACTS: Record<string, Contract> = Object.fromEntries(ALL.map((c) => [c.operation, c]));
export const OPERATIONS = ALL.map((c) => c.operation);

const ajv = new Ajv({ allErrors: false, strict: false });
const compiled = new Map<string, { input: ValidateFunction; output: ValidateFunction }>();
for (const c of ALL) compiled.set(c.operation, { input: ajv.compile(c.input), output: ajv.compile(c.output) });

export function getContract(op: string): Contract | null {
  return CONTRACTS[op] ?? null;
}
export function validateInput(op: string, input: unknown): string | null {
  const v = compiled.get(op)!.input;
  return v(input) ? null : ajv.errorsText(v.errors, { dataVar: "input" });
}
export function validateOutput(op: string, output: unknown): string | null {
  const v = compiled.get(op)!.output;
  return v(output) ? null : ajv.errorsText(v.errors, { dataVar: "output" });
}
/** Fingerprint of a contract, shown in receipts so anyone can tell which rules produced a result. */
export const contractHash = (op: string) => sha256(canonical(CONTRACTS[op])).slice(0, 16);

export const log2 = (n: number) => Math.log(n) / Math.LN2;
/** Number of ways to pick up to k items out of n, order ignored. */
export function subsetsUpTo(n: number, k: number): number {
  let total = 1, c = 1;
  for (let i = 1; i <= Math.min(k, n); i++) { c = (c * (n - i + 1)) / i; total += c; }
  return total;
}
/** Number of ordered selections of k out of n. */
export function arrangements(n: number, k: number): number {
  let t = 1;
  for (let i = 0; i < k; i++) t *= n - i;
  return t;
}
