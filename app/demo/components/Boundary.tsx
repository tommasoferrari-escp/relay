import Link from "next/link";
import type { ContractInfo, Run } from "../lib/types";

export type BoundaryRun = { label?: string; run: Run };

/**
 * The two sides of the boundary after a result: the exact JSON that left Relay, and what did not.
 * `children` adds to the "stayed inside" pane (the support demo shows the full order record there).
 */
export function Boundary({ receiver, inside = "Relay", runs, contract, children }: { receiver: string; inside?: string; runs: BoundaryRun[]; contract: ContractInfo; children?: React.ReactNode }) {
  if (!runs.length) return null;
  const last = runs[runs.length - 1].run;
  const many = runs.length > 1;
  const resets = new Date(last.budget.resets_at);
  return (
    <section aria-label="What crossed the boundary">
      <h2>What crossed the boundary</h2>
      <div className="split" style={{ marginTop: 12 }}>
        <div className="pane out" style={{ minWidth: 0 }}>
          <h3>What {receiver} received</h3>
          {runs.map(({ label, run }, i) => (
            <div key={`${run.receipt_id}-${i}`}>
              {label ? <p className="sm" style={{ margin: "10px 0 0" }}><b>{label}</b></p> : null}
              <pre style={many ? { margin: "4px 0" } : undefined}>{JSON.stringify(run.result, null, many ? undefined : 2)}</pre>
              <p className="sm muted">
                Receipt <code>{run.receipt_id}</code>. {run.cached ? "Same answer as earlier, served from cache. No budget used." : "Fresh answer."}
              </p>
            </div>
          ))}
          <p className="sm" style={{ marginBottom: 0 }}>
            <b>{last.budget.bits_left} of {contract.bits_per_30_days} bits</b> and <b>{last.budget.calls_left} of {contract.calls_per_30_days} answers</b> of this month&apos;s disclosure budget left
            {Number.isNaN(resets.getTime()) ? "." : `. It resets on ${resets.toLocaleDateString(undefined, { day: "numeric", month: "long" })}.`}
          </p>
        </div>
        <div className="pane in" style={{ minWidth: 0 }}>
          <h3>What stayed inside {inside}</h3>
          {children}
          <p className="sm muted" style={{ margin: children ? "12px 0 4px" : "0 0 4px" }}>The contract never releases:</p>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {contract.never_released.map((item) => (
              <li key={item}><span className="cross" aria-hidden="true">×</span> {item}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className="sm muted" style={{ marginTop: 10 }}>
        <Link href="/contracts">See the contract this result was checked against</Link> ({contract.title}, version {last.contract.version}, fingerprint <code>{last.contract.hash}</code>).
      </p>
    </section>
  );
}
