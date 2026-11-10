"use client";
import { useActionState, useState } from "react";
import type { ActionState } from "./actions";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="btn sm" onClick={() => { void navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}>{done ? "Copied" : "Copy"}</button>;
}
export function Secret({ label, value, note }: { label: string; value: string; note?: string }) {
  return <div className="note g"><b>{label}</b>{note ? <span className="sm"> {note}</span> : null}<pre style={{ margin: "8px 0", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{value}</pre><Copy text={value} /></div>;
}

/** A form bound to a server action, with pending, error and success states. `result` renders whatever the action returned. */
export type ResultKind = "app" | "key" | "agent" | "link" | "run" | "verify" | "connector" | "grant";
export function ActionForm({ action, children, submit, hidden, result, okText, small }: { action: Action; children?: React.ReactNode; submit: string; hidden?: Record<string, string>; result?: ResultKind; okText?: string; small?: boolean }) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form action={run}>
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <button className={`btn ${small ? "sm" : "primary"}`} disabled={pending}>{pending ? <span className="spin" aria-hidden="true" /> : null}{submit}</button>
      <div aria-live="polite">
        {state?.error && <p className="err">{state.error}</p>}
        {state?.ok && !result && <p className="okmsg">{okText ?? "Saved."}</p>}
        {state?.ok && result && state.data ? RESULTS[result](state.data) : null}
      </div>
    </form>
  );
}

function NewAppResult(d: Record<string, any>) {
  return <><Secret label="API key for this app." note="It is shown once. Store it on your server." value={d.api_key} /><p><a className="btn" href={`/console/apps/${d.app_id}`}>Open {d.name}</a></p></>;
}
function KeyResult(d: Record<string, any>) {
  return <Secret label="New API key." note="The old key stopped working. This one is shown once." value={d.api_key} />;
}
function AgentTokenResult(d: Record<string, any>) {
  return <><Secret label="Agent token." note="It works for this one grant only. Issuing another retires this one." value={d.agent_token} /><Secret label="Add it to Claude Code" value={`claude mcp add --transport http relay ${d.mcp_url} --header "Authorization: Bearer ${d.agent_token}"`} /></>;
}
function LinkResult(d: Record<string, any>) {
  return <div className="note g">Consent link created. It works once and expires in 30 minutes. <a className="btn sm" href={d.connect_url} target="_blank" rel="noreferrer">Open the consent screen</a><p className="sm" style={{ margin: "6px 0 0" }}>After you approve, reload this page. The new grant appears under Grants.</p></div>;
}
function RunResult(d: Record<string, any>) {
  return <div className="split" style={{ marginTop: 10 }}><div className="pane out"><h3>Released to the app</h3><pre>{JSON.stringify(d.result, null, 2)}</pre></div><div className="pane"><h3>Receipt</h3><dl className="kv"><dt>Receipt</dt><dd><code>{d.receipt_id}</code></dd><dt>Contract</dt><dd>{d.contract.operation} v{d.contract.version} <code>{d.contract.hash}</code></dd><dt>From cache</dt><dd>{d.cached ? "yes, not charged again" : "no"}</dd><dt>Budget left</dt><dd>{d.budget.bits_left} bits, {d.budget.calls_left} calls</dd></dl></div></div>;
}
function VerifyResult(d: Record<string, any>) {
  return d.ok ? <p className="okmsg">Log intact: {d.length} entries. Latest seal {String(d.head ?? "").slice(0, 16)}.</p> : <p className="err">The log failed its integrity check at entry {d.broken_at}.</p>;
}
const RESULTS: Record<ResultKind, (d: Record<string, any>) => React.ReactNode> = {
  app: NewAppResult, key: KeyResult, agent: AgentTokenResult, link: LinkResult, run: RunResult, verify: VerifyResult,
  connector: (d) => <p className="okmsg">Added. Use connector id <code>{d.connector_id}</code> in your definitions.</p>,
  grant: (d) => <p className="okmsg">Created <code>{d.grant_id}</code>. It is listed below.</p>,
};
export function ConfigEditor({ action, appId, initial, examples }: { action: Action; appId: string; initial: string; examples: Record<string, string> }) {
  const [text, setText] = useState(initial);
  return (
    <ActionForm action={action} submit="Save configuration" hidden={{ app_id: appId }} okText="Saved. People approve these exact definitions; changing one means asking them again.">
      <div className="row" style={{ marginBottom: 8 }}>{Object.entries(examples).map(([label, json]) => <button type="button" key={label} className="btn sm" onClick={() => setText(json)}>Load example: {label}</button>)}</div>
      <label className="field"><span>Configuration (JSON)</span><textarea name="config" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} rows={18} /></label>
    </ActionForm>
  );
}
