"use client";
import { useActionState, useState } from "react";
import { Icon } from "../components/Icon";
import type { ActionState } from "./actions";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="btn small" onClick={() => { void navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}><Icon name={done ? "check" : "copy"} className="s" />{done ? "Copied" : "Copy"}</button>;
}
/** A value shown once (a new key or token). Amber: it is handed to a person, who has to keep it. */
export function Secret({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="notice person">
      <Icon name="key" />
      <div className="stack s">
        <p><strong>{label}</strong>{note ? <span className="small"> {note}</span> : null}</p>
        <pre className="secret">{value}</pre>
        <div><Copy text={value} /></div>
      </div>
    </div>
  );
}

/** A form bound to a server action, with pending, error and success states. `result` renders whatever the action returned. */
export type ResultKind = "app" | "key" | "agent" | "link" | "run" | "verify" | "connector" | "grant";
type Tone = "primary" | "plain" | "danger";
export function ActionForm({ action, children, submit, hidden, result, okText, small, tone, wide, inline }: { action: Action; children?: React.ReactNode; submit: string; hidden?: Record<string, string>; result?: ResultKind; okText?: string; small?: boolean; tone?: Tone; wide?: boolean; inline?: boolean }) {
  const [state, run, pending] = useActionState(action, null);
  const kind = tone ?? (small ? "plain" : "primary");
  const btn = ["btn", kind === "plain" ? "" : kind, small ? "small" : ""].filter(Boolean).join(" ");
  return (
    <form action={run} className={["form", wide ? "wide" : "", inline ? "inline" : ""].filter(Boolean).join(" ")}>
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <div className="row"><button className={btn} disabled={pending} aria-busy={pending || undefined}>{pending ? <span className="spin" aria-hidden="true" /> : null}{submit}</button></div>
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
  return (
    <div className="notice ok">
      <Icon name="check" />
      <div className="stack s">
        <p>Consent link created. It works once and expires in 30 minutes.</p>
        <div><a className="btn small" href={d.connect_url} target="_blank" rel="noreferrer">Open the consent screen<Icon name="external" className="s" /></a></div>
        <p className="small">After you approve, reload this page. The new grant appears under Grants.</p>
      </div>
    </div>
  );
}
function RunResult(d: Record<string, any>) {
  return (
    <div className="record">
      <div className="record-sides">
        <div>
          <h3>Released to the app</h3>
          <pre>{JSON.stringify(d.result, null, 2)}</pre>
        </div>
        <div className="stayed">
          <h3>Receipt</h3>
          <dl className="kv">
            <dt>Receipt</dt><dd><code className="instrument">{d.receipt_id}</code></dd>
            <dt>Contract</dt><dd><span className="measured">{d.contract.operation} v{d.contract.version}</span> <code className="instrument">{d.contract.hash}</code></dd>
            <dt>From cache</dt><dd>{d.cached ? "yes, not charged again" : "no"}</dd>
            <dt>Budget left</dt><dd><span className="measured instrument">{d.budget.bits_left} bits, {d.budget.calls_left} calls</span></dd>
          </dl>
        </div>
      </div>
    </div>
  );
}
function VerifyResult(d: Record<string, any>) {
  return d.ok
    ? <p className="notice ok"><Icon name="check" /><span>Log intact: {d.length} entries. Latest seal <span className="measured instrument">{String(d.head ?? "").slice(0, 16)}</span>.</span></p>
    : <p className="notice bad"><Icon name="alert" /><span>The log failed its integrity check at entry {d.broken_at}.</span></p>;
}
const RESULTS: Record<ResultKind, (d: Record<string, any>) => React.ReactNode> = {
  app: NewAppResult, key: KeyResult, agent: AgentTokenResult, link: LinkResult, run: RunResult, verify: VerifyResult,
  connector: (d) => <p className="okmsg">Added. Use connector id <code>{d.connector_id}</code> in your definitions.</p>,
  grant: (d) => <p className="okmsg">Created <code>{d.grant_id}</code>. It is listed below.</p>,
};
export function ConfigEditor({ action, appId, initial, examples }: { action: Action; appId: string; initial: string; examples: Record<string, string> }) {
  const [text, setText] = useState(initial);
  return (
    <ActionForm action={action} submit="Save configuration" hidden={{ app_id: appId }} wide okText="Saved. People approve these exact definitions; changing one means asking them again.">
      <div className="row">{Object.entries(examples).map(([label, json]) => <button type="button" key={label} className="btn small" onClick={() => setText(json)}>Load example: {label}</button>)}</div>
      <label className="field"><span>Configuration (JSON)</span><textarea name="config" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} rows={18} /></label>
    </ActionForm>
  );
}
