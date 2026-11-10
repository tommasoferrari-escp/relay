#!/usr/bin/env node
// Source fingerprint: one sha256 over every source file, so a running deployment can be matched to the code it was built from.
// Usage: node scripts/fingerprint.mjs   (writes public/fingerprint.json)
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DIRS = ["app", "lib", "contracts", "public/sdk", "tests", "scripts"];
export const FILES = ["package.json", "package-lock.json", "next.config.ts", "tsconfig.json", "vitest.config.mts"];
const SKIP = new Set(["node_modules", ".next"]);
const sha256 = (data) => createHash("sha256").update(data).digest("hex");

function walk(root, rel, out) {
  let entries;
  try { entries = readdirSync(path.join(root, rel), { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (e.name.startsWith(".") || SKIP.has(e.name)) continue;
    const child = `${rel}/${e.name}`; // always forward slashes, so the value is the same on every platform
    if (e.isDirectory()) walk(root, child, out);
    else if (e.isFile()) out.push(child);
  }
}

/** sha256 over the sorted list of `path\0sha256(content)\n`. Returns { fingerprint, files }. */
export function fingerprint(rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")) {
  const files = [];
  for (const dir of DIRS) walk(rootDir, dir, files);
  for (const f of FILES) { const p = path.join(rootDir, f); if (existsSync(p) && statSync(p).isFile()) files.push(f); }
  files.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)); // code-unit order, independent of locale
  const h = createHash("sha256");
  for (const f of files) h.update(`${f}\0${sha256(readFileSync(path.join(rootDir, f)))}\n`);
  return { fingerprint: h.digest("hex"), files: files.length };
}

const isMain = () => { try { return !!process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]); } catch { return false; } };
if (isMain()) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const out = { ...fingerprint(root), generated_at: new Date().toISOString() };
  mkdirSync(path.join(root, "public"), { recursive: true });
  writeFileSync(path.join(root, "public", "fingerprint.json"), `${JSON.stringify(out, null, 2)}\n`);
  console.log(JSON.stringify(out, null, 2));
}
