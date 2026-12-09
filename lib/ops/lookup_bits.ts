import type { FieldDef, LookupDef } from "../config";
import { log2 } from "../contracts";
import { DAY_MS } from "../env";

/**
 * How much one lookup answer can reveal, from the registered definition alone. Kept apart from the operation so that
 * saving a definition can be refused on its width without loading any data source.
 */
export const FIRST_DAY = 0, LAST_DAY = Date.UTC(2099, 11, 31);
const DAYS = (LAST_DAY - FIRST_DAY) / DAY_MS + 1;

export const gridSize = (f: Extract<FieldDef, { type: "number" }>) => Math.floor((f.max - f.min) / f.step + 1e-9) + 1;
/** How many different values a field can take, not counting "nothing". */
export const fieldStates = (f: FieldDef): number => (f.type === "enum" ? f.values.length : f.type === "boolean" ? 2 : f.type === "date" ? DAYS : gridSize(f));
/** Upper bound on what one answer reveals: found or not, plus every field at its widest (each can also be empty). */
export const lookupBits = (def: LookupDef): number => Math.ceil((1 + Object.values(def.fields).reduce((sum, f) => sum + log2(fieldStates(f) + 1), 0)) * 100) / 100;
