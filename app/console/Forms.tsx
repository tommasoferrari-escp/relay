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
        <p>Test link created. It works once and expires in 30 minutes.</p>
        <div><a className="btn small" href={d.connect_url} target="_blank" rel="noreferrer">Open the approval window<Icon name="external" className="s" /></a></div>
        <p className="small">After you approve, reload this page. The new approval appears in the list above.</p>
      </div>
    </div>
  );
}
function RunResult(d: Record<string, any>) {
  return (
    <div className="record">
      <div className="record-sides">
        <div>
          <h3>The answer that comes back</h3>
          <pre>{JSON.stringify(d.result, null, 2)}</pre>
        </div>
        <div className="stayed">
          <h3>Receipt</h3>
          <dl className="kv">
            <dt>Receipt</dt><dd><code className="instrument">{d.receipt_id}</code></dd>
            <dt>Contract</dt><dd><span className="measured">{d.contract.operation} v{d.contract.version}</span> <code className="instrument">{d.contract.hash}</code></dd>
            <dt>From cache</dt><dd>{d.cached ? "yes, not charged again" : "no"}</dd>
            <dt>Limit left</dt><dd><span className="measured instrument">{d.budget.bits_left} bits, {d.budget.calls_left} calls</span></dd>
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
  connector: (d) => <p className="okmsg">Added. Use the id <code>{d.connector_id}</code> as the connector in your questions.</p>,
  grant: (d) => <p className="okmsg">Permission created. It is in the list above, with the id <code>{d.grant_id}</code>.</p>,
};
/** The questions an app may ask, as JSON. Starting from the working example is the first thing offered. */
export function ConfigEditor({ action, appId, initial, example, exampleNote, okText, empty }: { action: Action; appId: string; initial: string; example: string; exampleNote: string; okText: string; empty: boolean }) {
  const [text, setText] = useState(initial);
  const [loaded, setLoaded] = useState(false);
  return (
    <ActionForm action={action} submit="Save questions" hidden={{ app_id: appId }} wide okText={okText}>
      <div className="c-example">
        <div className="stack s">
          <h3>{empty ? "Start from a working example" : "Need a reference? Load the example"}</h3>
          <p className="small muted">{exampleNote}</p>
        </div>
        <button type="button" className="btn" onClick={() => { setText(example); setLoaded(true); }}><Icon name="file" className="s" />Load example</button>
        {loaded ? <p className="okmsg c-example-note" role="status">The example is in the editor below. Nothing is stored until you choose Save questions.</p> : null}
      </div>
      <label className="field"><span>Your questions, written as JSON</span><textarea name="config" value={text} onChange={(e) => { setText(e.target.value); setLoaded(false); }} spellCheck={false} rows={18} /><small>This is the part a developer usually fills in. The exact format of each kind is in the <a href="/docs">docs</a>.</small></label>
    </ActionForm>
  );
}

/** Try it: choose a permission and a question; the example input for that question is filled in. */
export type TryGrant = { id: string; who: string; operations: string[] };
export type TryQuestion = { operation: string; title: string; summary: string; example: string };
export function TryIt({ action, appId, grants, questions }: { action: Action; appId: string; grants: TryGrant[]; questions: TryQuestion[] }) {
  const allowed = (grantId: string) => { const g = grants.find((x) => x.id === grantId) ?? grants[0]; const list = questions.filter((q) => g.operations.includes(q.operation)); return list.length ? list : questions; };
  const [grantId, setGrantId] = useState(grants[0].id);
  const [operation, setOperation] = useState(allowed(grants[0].id)[0].operation);
  const options = allowed(grantId);
  const current = options.find((q) => q.operation === operation) ?? options[0];
  const [input, setInput] = useState(current.example);
  const pick = (op: string, within = options) => { const q = within.find((x) => x.operation === op) ?? within[0]; setOperation(q.operation); setInput(q.example); };
  return (
    <ActionForm action={action} submit="Run this question" hidden={{ app_id: appId }} result="run" wide>
      <div className="cols c2">
        <label className="field"><span>Ask as</span>
          <select name="grant_id" value={grantId} onChange={(e) => { setGrantId(e.target.value); pick(operation, allowed(e.target.value)); }}>{grants.map((g) => <option key={g.id} value={g.id}>{g.who} ({g.id})</option>)}</select>
          <small>The permission the question runs under.</small>
        </label>
        <label className="field"><span>Question</span>
          <select name="operation" value={current.operation} onChange={(e) => pick(e.target.value)}>{options.map((q) => <option key={q.operation} value={q.operation}>{q.title} ({q.operation})</option>)}</select>
          <small>{current.summary}</small>
        </label>
      </div>
      <label className="field"><span>Details of the question (JSON)</span><textarea name="input" className="short" rows={5} value={input} onChange={(e) => setInput(e.target.value)} spellCheck={false} /><small>Filled in with an example for the question you picked. Change the values to try other cases.</small></label>
    </ActionForm>
  );
}
