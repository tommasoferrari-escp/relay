import { llmConfig } from "./env";

export type LlmCall = { system: string; user: string; maxTokens: number };
type LlmFn = (call: LlmCall) => Promise<string>;
let override: LlmFn | null = null;
/** Tests replace the model with a scripted one, including a hostile one. */
export const setLlmForTests = (fn: LlmFn | null) => { override = fn; };
export const llmAvailable = () => !!override || llmConfig().enabled;

/**
 * One isolated model call. The model has no tools, no network and no memory, and whatever it returns is treated as untrusted
 * until the release check has validated it against the contract.
 */
export async function complete(call: LlmCall): Promise<string> {
  if (override) return override(call);
  const cfg = llmConfig();
  if (!cfg.enabled) throw new Error("no model configured");
  const res = await fetch(`${cfg.baseUrl}/v1/messages`, {
    method: "POST",
    headers: { "x-api-key": cfg.apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: cfg.model, max_tokens: call.maxTokens, system: call.system, messages: [{ role: "user", content: call.user }] }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`model call failed (${res.status})`);
  const j = (await res.json()) as { content?: { type: string; text?: string }[] };
  return (j.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
}

/** Pull the first JSON object out of a model reply. Returns null when there is none. */
export function firstJson(text: string): any | null {
  const start = text.indexOf("{");
  if (start < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) { try { return JSON.parse(text.slice(start, i + 1)); } catch { return null; } }
  }
  return null;
}
