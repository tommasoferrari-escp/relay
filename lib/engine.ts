import { type App, type Grant, chainOfGrant, getApp, getGrant, getSubject } from "./apps";
import { appendEvent } from "./audit";
import { contractHash, getContract, validateInput, validateOutput } from "./contracts";
import { canonical, sha256 } from "./crypto";
import { RelayError, bad, denied, notFound } from "./errors";
import { getAnswer, putAnswer, remaining, reserve } from "./ledger";
import { aggregate } from "./ops/aggregate";
import { check } from "./ops/check";
import { findSlots } from "./ops/find_slots";
import { lookup } from "./ops/lookup";
import { profile } from "./ops/profile";
import { rankOptions } from "./ops/rank_options";
import type { OpDef } from "./ops/types";

const OPS: Record<string, OpDef> = { find_slots: findSlots, rank_options: rankOptions, check, aggregate, profile, lookup };
export type Channel = "api" | "mcp" | "console";
export type RunResult = { result: unknown; receipt_id: string; cached: boolean; contract: { operation: string; version: string; hash: string }; budget: { bits_left: number; calls_left: number; resets_at: string } };

/**
 * The boundary. Every request, from an app or an agent, goes through these steps in this order:
 *   1 Check    is the grant valid for this app and this operation, and does the request fit the contract?
 *   2 Budget   will this answer fit the disclosure budget? If not, stop before touching any data.
 *   3 Fetch    read only what the operation needs.
 *   4 Compute  rules, or an isolated model with no tools.
 *   5 Release  the result must match the contract's schema and its own checks, or nothing leaves.
 *   6 Record   append to the tamper-evident log and return the receipt.
 */
export async function runOperation(req: { app: App; grantId: string; operation: string; input: unknown; channel: Channel }): Promise<RunResult> {
  const now = Date.now();
  const contract = getContract(req.operation);
  if (!contract) throw notFound("unknown_operation", `There is no operation called "${req.operation}"`);
  const grant = await getGrant(String(req.grantId ?? ""));
  // An app must never learn whether another app's grant exists, so the answer is the same for "missing" and "not yours".
  if (!grant || grant.app_id !== req.app.id) throw notFound("grant_not_found", "No such grant for this app");
  const chain = chainOfGrant(grant);
  const base = { chain, app_id: req.app.id, grant_id: grant.id, operation: req.operation };
  const refuse = async (err: RelayError): Promise<never> => {
    await appendEvent({ ...base, type: "operation.refused", detail: { code: err.code, channel: req.channel } });
    throw err;
  };

  // 1 Check
  if (grant.revoked_at) return refuse(denied("grant_revoked", "This grant was revoked"));
  if (grant.expires_at <= now) return refuse(denied("grant_expired", "This grant has expired"));
  if (!grant.operations.includes(req.operation)) return refuse(denied("operation_not_granted", "This grant does not cover that operation"));
  if (!contract.modes.includes(req.app.mode)) return refuse(bad("wrong_mode", `${req.operation} is not available for ${req.app.mode}-mode apps`));
  const schemaError = validateInput(req.operation, req.input);
  if (schemaError) return refuse(bad("invalid_input", schemaError));
  const op = OPS[req.operation];
  const ctx = { app: req.app, grant, now };
  let input: any;
  try { input = await op.normalize(ctx, req.input); } catch (e) { return refuse(e instanceof RelayError ? e : bad("invalid_input", "The request could not be read")); }

  // The budget and the answer cache belong to the person (for this app), not to one approval.
  // Approving again, or revoking and approving, therefore never resets what an app has already learned.
  const subject = grant.subject_id ? await getSubject(grant.subject_id) : null;
  const meter = subject ? { id: `sub:${subject.id}`, created_at: subject.created_at } : { id: grant.id, created_at: grant.created_at };

  const inputHash = sha256(canonical(input));
  const epoch = Math.floor(now / (contract.disclosure.cache_hours * 3600_000));
  const meta = { operation: contract.operation, version: contract.version, hash: contractHash(contract.operation) };

  // The same question inside the same period gets the same answer, at no cost, so asking again reveals nothing new.
  const hit = await getAnswer(meter.id, req.operation, inputHash, epoch);
  if (hit) return { result: hit.output, receipt_id: hit.receipt_id, cached: true, contract: meta, budget: await remaining(meter, contract, now) };

  // 2 Budget
  const bits = op.bits(ctx, input);
  if (!(bits >= 0) || bits > contract.disclosure.max_bits_per_call + 1e-9) return refuse(denied("over_contract_limit", "This request could reveal more than the contract allows in one answer"));
  try { await reserve(meter, contract, bits, now); } catch (e) { return refuse(e as RelayError); }

  // 3 Fetch and 4 Compute
  let produced;
  try { produced = await op.run(ctx, input); } catch (e) {
    return refuse(e instanceof RelayError ? e : new RelayError("compute_failed", 502, "The operation could not be completed"));
  }

  // 5 Release
  const problem = validateOutput(req.operation, produced.output) ?? op.release?.(ctx, input, produced.output) ?? null;
  if (problem) {
    await appendEvent({ ...base, type: "operation.blocked", detail: { reason: problem, channel: req.channel } });
    throw new RelayError("release_blocked", 502, "The result did not pass the release check, so nothing was released");
  }

  // 6 Record
  const ev = await appendEvent({ ...base, type: "operation.released", detail: { channel: req.channel, contract: meta, input, output: produced.output, output_hash: sha256(canonical(produced.output)), bits, ...produced.meta } });
  await putAnswer(meter.id, req.operation, inputHash, epoch, produced.output, ev.id);
  return { result: produced.output, receipt_id: ev.id, cached: false, contract: meta, budget: await remaining(meter, contract, now) };
}

/** Same pipeline for an agent that only holds a grant-bound token. */
export async function runForGrant(grant: Grant, operation: string, input: unknown): Promise<RunResult> {
  const app = await getApp(grant.app_id);
  if (!app) throw notFound("grant_not_found", "No such grant");
  return runOperation({ app, grantId: grant.id, operation, input, channel: "mcp" });
}
