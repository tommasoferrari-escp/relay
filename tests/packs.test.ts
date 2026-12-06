import { describe, expect, it } from "vitest";
import { validateConfig } from "../lib/config";
import { CONTRACTS } from "../lib/contracts";
import { lookupBits } from "../lib/ops/lookup_bits";
import { PACKS, addPack, packId } from "../lib/packs";
import { objectFor, presetById } from "../lib/sources/presets";

const STRIPE = /^\/(charges|subscriptions|invoices)\/\{[a-z_]+\}$/;
const HUBSPOT = /^\/(contacts|deals)(\/email)?\/\{[a-z_]+\}$/;

describe("ready-made question packs", () => {
  for (const pack of PACKS) {
    const all = pack.questions.map((q) => q.id);
    it(`${pack.name}: every question is a valid registered question`, () => {
      const { config, added } = addPack({}, pack, "con_test", all);
      expect(added).toBe(all.length);
      const clean = validateConfig(config);
      for (const q of pack.questions) {
        const id = packId(pack, q);
        const def = q.kind === "check" ? clean.checks![id] : clean.lookups![id];
        expect(def.connector).toBe("con_test");
        // Every parameter in the path is a registered parameter, and the other way round.
        const inPath = [...def.path!.matchAll(/\{([a-z_]+)\}/g)].map((m) => m[1]).sort();
        expect(inPath).toEqual(Object.keys(def.params).sort());
      }
      for (const def of Object.values(clean.lookups ?? {})) expect(lookupBits(def)).toBeLessThanOrEqual(CONTRACTS.lookup.disclosure.max_bits_per_call);
    });
    it(`${pack.name}: every path is one the connector can read`, () => {
      for (const q of pack.questions) {
        if (pack.tool === "stripe") expect(q.def.path).toMatch(STRIPE);
        else if (pack.tool === "hubspot") expect(q.def.path).toMatch(HUBSPOT);
        else expect(objectFor(presetById(pack.tool)!, q.def.path!)).toBeTruthy();
      }
    });
  }
  it("never overwrites a question the company already has", () => {
    const pack = PACKS[0];
    const first = addPack({}, pack, "con_a", [pack.questions[0].id]).config;
    const again = addPack(first, pack, "con_b", [pack.questions[0].id]);
    expect(again.added).toBe(0);
    expect(again.config.checks![packId(pack, pack.questions[0])].connector).toBe("con_a");
  });
});
