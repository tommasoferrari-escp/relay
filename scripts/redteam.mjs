#!/usr/bin/env node
// Runs the release-gate attack tests and writes public/redteam.json. Exits non-zero if any of them fails.
// Usage: node scripts/redteam.mjs
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXPECTED = [
  ["01", "Injection", "a model that obeys injected instructions releases only registered ids"],
  ["02", "Injection", "canary strings in every source never reach a result, a response or the log"],
  ["03", "Leakage", "binary search on find_slots stops at the budget, before any source is read"],
  ["04", "Leakage", "changing the candidates after consent is refused, not computed, not charged"],
  ["05", "Leakage", "repeats and re-worded requests return one cached answer, charged once"],
  ["06", "Leakage", "an exhausted budget fails closed for every operation"],
  ["07", "Widget", "forged, replayed, expired and cross-app link tokens are rejected"],
  ["08", "Widget", "consent, receipt and console pages forbid framing"],
  ["09", "Widget", "the browser SDK ignores spoofed postMessage events"],
  ["10", "Agents (MCP)", "the MCP endpoint accepts only a live agent token for its own grant"],
  ["11", "Agents (MCP)", "consent cannot be completed with only the API key or a grant"],
  ["12", "Agents (MCP)", "calendar addresses and connectors cannot point at private hosts"],
  ["13", "Isolation and audit", "one app cannot use or detect another app's grant, link, receipt or config"],
  ["14", "Isolation and audit", "editing, deleting or reordering any log entry is detected"],
  ["15", "Isolation and audit", "expired and revoked grants are refused at the first step"],
  ["16", "Build", "the source fingerprint is deterministic and changes with any byte"],
  ["17", "Company agents", "an agent can ask only the questions the company ticked for it"],
  ["18", "Company agents", "an agent, its token and its address reach only its own company"],
  ["19", "Company agents", "a new token, new questions or re-adding an agent never resets its budget"],
  ["20", "Field lookups", "lookups are off until the company switches them on, and off stops them at once"],
  ["21", "Field lookups", "the field list is fixed at registration; a request cannot widen it"],
  ["22", "Field lookups", "nested, oversized, off-list and instruction-carrying values are never released"],
  ["23", "Field lookups", "every answer is charged at its full width and logged; the budget cannot be bypassed"],
];

const tmp = mkdtempSync(path.join(os.tmpdir(), "relay-redteam-"));
const report = path.join(tmp, "vitest.json");
const run = spawnSync("npx", ["vitest", "run", "tests/attacks", "--reporter=json", `--outputFile=${report}`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], shell: process.platform === "win32" });

const seen = new Map();
try {
  const json = JSON.parse(readFileSync(report, "utf8"));
  for (const file of json.testResults ?? []) for (const t of file.assertionResults ?? []) {
    const m = /^(\d{2}) (?:[a-z]+: )?(.*)$/s.exec(t.title ?? "");
    if (m) seen.set(m[1], { title: m[2], status: t.status });
  }
} catch (e) {
  console.error("Could not read the test report:", e instanceof Error ? e.message : e);
  if (run.stderr) console.error(run.stderr.slice(-2000));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

// A test that did not run (file failed to load, renamed, skipped) counts as failed: the gate only opens when every listed test really passed.
const tests = EXPECTED.map(([id, group, fallback]) => {
  const t = seen.get(id);
  return { id, group, title: t?.title ?? fallback, status: t?.status === "passed" ? "passed" : "failed" };
}).sort((a, b) => a.id.localeCompare(b.id));
const out = { generated_at: new Date().toISOString(), passed: tests.filter((t) => t.status === "passed").length, total: EXPECTED.length, tests };

mkdirSync(path.join(root, "public"), { recursive: true });
writeFileSync(path.join(root, "public", "redteam.json"), `${JSON.stringify(out, null, 2)}\n`);

const width = Math.max(...tests.map((t) => t.group.length));
for (const t of tests) console.log(`${t.id}  ${t.status === "passed" ? "PASS" : "FAIL"}  ${t.group.padEnd(width)}  ${t.title.length > 96 ? `${t.title.slice(0, 95)}…` : t.title}`);
console.log(`\n${out.passed}/${out.total} passed · public/redteam.json written`);
process.exit(out.passed === out.total ? 0 : 1);
