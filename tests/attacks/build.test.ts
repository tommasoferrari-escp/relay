import { execFileSync } from "node:child_process";
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { fingerprint } from "../../scripts/fingerprint.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const tmp: string[] = [];
afterAll(() => { for (const d of tmp) rmSync(d, { recursive: true, force: true }); });

describe("build", () => {
  it("16 build: the source fingerprint is deterministic and changes when one byte of any source file changes", () => {
    // A temporary copy of real source files, so the test never races with someone editing the working tree.
    const copy = mkdtempSync(path.join(os.tmpdir(), "relay-fp-"));
    tmp.push(copy);
    for (const dir of ["contracts", "public/sdk", "scripts"]) cpSync(path.join(ROOT, dir), path.join(copy, dir), { recursive: true });
    for (const f of ["lib/engine.ts", "lib/ledger.ts", "app/api/mcp/route.ts", "tests/helpers.ts", "package.json", "next.config.ts", "tsconfig.json", "vitest.config.mts"]) {
      mkdirSync(path.dirname(path.join(copy, f)), { recursive: true });
      cpSync(path.join(ROOT, f), path.join(copy, f));
    }
    const a = fingerprint(copy);
    expect(a.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(a.files).toBeGreaterThanOrEqual(15);
    expect(fingerprint(copy)).toEqual(a);

    // an identical second copy in another place gives the same value: nothing but paths and bytes goes in
    const twin = mkdtempSync(path.join(os.tmpdir(), "relay-fp-"));
    tmp.push(twin);
    cpSync(copy, twin, { recursive: true });
    expect(fingerprint(twin)).toEqual(a);

    // one byte changed, in each kind of place
    for (const f of ["lib/engine.ts", "contracts/find_slots.json", "public/sdk/relay.js", "app/api/mcp/route.ts", "tests/helpers.ts", "scripts/fingerprint.mjs", "package.json", "next.config.ts"]) {
      const file = path.join(copy, f), original = readFileSync(file);
      const flipped = Buffer.from(original);
      flipped[Math.floor(flipped.length / 2)] ^= 1;
      writeFileSync(file, flipped);
      const changed = fingerprint(copy);
      expect(changed.fingerprint, f).not.toBe(a.fingerprint);
      expect(changed.files, f).toBe(a.files);
      writeFileSync(file, original);
      expect(fingerprint(copy), f).toEqual(a);
    }
    // one byte appended, a file added, a file renamed, a file removed
    appendFileSync(path.join(copy, "lib/ledger.ts"), " ");
    expect(fingerprint(copy).fingerprint).not.toBe(a.fingerprint);
    cpSync(path.join(twin, "lib/ledger.ts"), path.join(copy, "lib/ledger.ts"));
    expect(fingerprint(copy)).toEqual(a);
    writeFileSync(path.join(copy, "lib/backdoor.ts"), "");
    expect(fingerprint(copy)).toEqual({ fingerprint: expect.not.stringMatching(a.fingerprint), files: a.files + 1 });
    rmSync(path.join(copy, "lib/backdoor.ts"));
    renameSync(path.join(copy, "lib/ledger.ts"), path.join(copy, "lib/ledger2.ts"));
    expect(fingerprint(copy).fingerprint).not.toBe(a.fingerprint);
    renameSync(path.join(copy, "lib/ledger2.ts"), path.join(copy, "lib/ledger.ts"));
    // two files swapping their contents is a change too
    const x = readFileSync(path.join(copy, "lib/engine.ts")), y = readFileSync(path.join(copy, "lib/ledger.ts"));
    writeFileSync(path.join(copy, "lib/engine.ts"), y); writeFileSync(path.join(copy, "lib/ledger.ts"), x);
    expect(fingerprint(copy).fingerprint).not.toBe(a.fingerprint);
    writeFileSync(path.join(copy, "lib/engine.ts"), x); writeFileSync(path.join(copy, "lib/ledger.ts"), y);
    expect(fingerprint(copy)).toEqual(a);

    // things that are not source do not move it
    for (const f of ["node_modules/x/index.js", "lib/node_modules/y.js", ".next/server/app.js", "app/.cache/z", ".env", "lib/.DS_Store", "public/fingerprint.json", "public/redteam.json", "README.md", "tsconfig.tsbuildinfo"]) {
      mkdirSync(path.dirname(path.join(copy, f)), { recursive: true });
      writeFileSync(path.join(copy, f), "noise");
    }
    expect(fingerprint(copy)).toEqual(a);

    // the real tree: runs, covers the product, and the command-line form writes the same shape
    const real = fingerprint(ROOT);
    expect(real.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(real.files).toBeGreaterThan(60);
    const printed = JSON.parse(execFileSync(process.execPath, [path.join(twin, "scripts/fingerprint.mjs")], { encoding: "utf8" }));
    expect(Object.keys(printed).sort()).toEqual(["files", "fingerprint", "generated_at"]);
    expect(Number.isNaN(Date.parse(printed.generated_at))).toBe(false);
    const written = JSON.parse(readFileSync(path.join(twin, "public/fingerprint.json"), "utf8"));
    expect(written).toEqual(printed);
    expect({ fingerprint: printed.fingerprint, files: printed.files }).toEqual(a); // public/fingerprint.json itself is not part of the hash
  });
});
