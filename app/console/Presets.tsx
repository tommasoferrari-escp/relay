"use client";
import { useEffect, useRef, useState } from "react";
import type { PresetCard, Proof } from "@/lib/sources/presets";

/** The fields for one tool from the preset list. Which extra fields show depends on the tool: some need an account name, some a second credential. */
export function PresetFields({ presets, proof, spec }: { presets: PresetCard[]; proof: Record<Proof, string>; spec: string }) {
  const first = presets[0]?.id ?? "";
  const [id, setId] = useState(first);
  const select = useRef<HTMLSelectElement>(null);
  // After a successful submit the form is reset, which puts the list back on its first entry; the fields follow it.
  useEffect(() => {
    const form = select.current?.form;
    const onReset = () => setId(first);
    form?.addEventListener("reset", onReset);
    return () => form?.removeEventListener("reset", onReset);
  }, [first]);
  const p = presets.find((x) => x.id === id) ?? presets[0];
  if (!p) return null;
  const groups = [...new Set(presets.map((x) => x.group))];
  return (
    <>
      <label className="field"><span>Tool</span>
        <select ref={select} name="preset" value={p.id} onChange={(e) => setId(e.target.value)}>
          {groups.map((g) => <optgroup key={g} label={g}>{presets.filter((x) => x.group === g).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}
        </select>
      </label>
      <label className="field"><span>Name</span><input type="text" name="label" placeholder={p.name} /></label>
      {p.account && <label className="field"><span>{p.account.label}</span><input key={p.id} type="text" name="account" placeholder={p.account.hint} autoComplete="off" required /></label>}
      {p.user && <label className="field"><span>{p.user.label}</span><input key={p.id} type="text" name="user" placeholder={p.user.hint} autoComplete="off" required /></label>}
      <label className="field"><span>{p.credential} (stored encrypted)</span><input type="password" name="token" autoComplete="off" required /></label>
      <p className="small muted">
        A check reads one record, for example <code>{p.example}</code>.{" "}
        {proof[p.proof]}{" "}
        {p.spec && <>{spec}{" "}</>}
        <a href={p.docs} target="_blank" rel="noreferrer">API reference</a>
      </p>
    </>
  );
}
