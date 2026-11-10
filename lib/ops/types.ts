import type { App, Grant } from "../apps";

export type OpCtx = { app: App; grant: Grant; now: number };
export type OpResult = { output: unknown; meta: Record<string, unknown> };
export type OpDef<I = any> = {
  /** Shape the request into its canonical form. Similar requests must collapse to the same form so they share one cached answer. */
  normalize(ctx: OpCtx, input: any): I | Promise<I>;
  /** Upper bound, in bits, on what one answer to this request can reveal. */
  bits(ctx: OpCtx, input: I): number;
  /** Fetch only what is needed and compute. Whatever is returned still has to pass release. */
  run(ctx: OpCtx, input: I): Promise<OpResult>;
  /** Checks beyond the output schema. Return a reason to block the release. */
  release?(ctx: OpCtx, input: I, output: any): string | null;
};
