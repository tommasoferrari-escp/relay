"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type Con = { id: string; kind: string; label: string };
type State = {
  app: { name: string };
  origin: string;
  return_url: string | null;
  operations: { operation: string; title: string; gets: string; never_sees: string; source: string }[];
  scope: {
    candidate_sets: { id: string; title: string; options: string[] }[];
    aggregates: { id: string; title: string }[];
    profiles: { id: string; title: string; attributes: { key: string; label: string; options: { id: string; label: string }[] }[] }[];
  };
  needed: { kind: "calendar" | "documents" | "transactions"; connected: Con[] }[];
  google_calendar: boolean;
};
type Facts = Record<string, Record<string, string>>;

const SOURCE_TITLE = { calendar: "Your calendar", documents: "Your notes and documents", transactions: "Your bank history" } as const;
const SOURCE_HINT = {
  calendar: "Relay reads busy and free times only. Titles, people and places are dropped the moment the file is read.",
  documents: "Used inside Relay to work out the answer. The app never receives them.",
  transactions: "Merchant names are dropped after each row is sorted into a category. The app never receives rows.",
} as const;

export function ConnectClient({ token, initial }: { token: string; initial: State }) {
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [days, setDays] = useState(30);
  const [facts, setFacts] = useState<Facts | null>(null);
  const [feed, setFeed] = useState("");
  const [done, setDone] = useState<{ grant_id: string; receipt_url: string } | null>(null);
  const [declined, setDeclined] = useState(false);
  const [opened, setOpened] = useState(true); // true when another window opened this one and is waiting for the answer
  useEffect(() => { setOpened(!!window.opener); }, []);
  const backTo = (status: string, grantId?: string) => {
    if (!state.return_url) return null;
    const u = new URL(state.return_url);
    u.searchParams.set("relay_status", status);
    if (grantId) u.searchParams.set("relay_grant", grantId);
    return u.toString();
  };
  const tz = useRef("Europe/Berlin");
  useEffect(() => { try { tz.current = Intl.DateTimeFormat().resolvedOptions().timeZone || tz.current; } catch { /* keep default */ } }, []);

  const api = useCallback(async (path: string, init?: { method?: string; body?: unknown }) => {
    const res = await fetch(`/api/connect/${encodeURIComponent(token)}${path}`, { method: init?.method ?? (init?.body ? "POST" : "GET"), headers: init?.body ? { "content-type": "application/json" } : undefined, body: init?.body ? JSON.stringify(init.body) : undefined });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j?.error?.message ?? "Something went wrong. Please try again.");
    return j;
  }, [token]);
  const refresh = useCallback(async () => setState(await api("")), [api]);
  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label); setError(null);
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); } finally { setBusy(null); }
  };
  const add = (label: string, body: Record<string, unknown>) => run(label, async () => { await api("/sources", { body: { ...body, timezone: tz.current } }); await refresh(); });
  const upload = (label: string, kind: string, file: File | undefined) => {
    if (!file) return;
    if (file.size > 4_000_000) { setError("That file is larger than 4 MB."); return; }
    void run(label, async () => { await api("/sources", { body: { kind, name: file.name, text: await file.text(), timezone: tz.current } }); await refresh(); });
  };

  const hasProfiles = state.scope.profiles.length > 0;
  const docsConnected = state.needed.find((n) => n.kind === "documents")?.connected.length ?? 0;
  const allConnected = state.needed.every((n) => n.connected.length > 0);
  // Profile facts are suggested once documents are connected; the person then decides what is shared.
  useEffect(() => {
    if (!hasProfiles || !docsConnected) { setFacts(null); return; }
    let live = true;
    setBusy("suggest");
    api("/propose", { body: {} }).then((j) => {
      if (!live) return;
      const next: Facts = {};
      for (const p of state.scope.profiles) {
        next[p.id] = {};
        for (const a of p.attributes) { const v = j.profiles?.[p.id]?.facts?.[a.key]; if (typeof v === "string") next[p.id][a.key] = v; }
      }
      setFacts(next);
    }).catch((e) => live && setError(e.message)).finally(() => live && setBusy(null));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasProfiles, docsConnected]);

  const tell = (msg: Record<string, unknown>) => { try { window.opener?.postMessage(msg, state.origin); } catch { /* opener gone */ } };
  const allow = () => run("allow", async () => {
    const j = await api("/approve", { body: { days, facts: facts ?? undefined, timezone: tz.current } });
    setDone({ grant_id: j.grant_id, receipt_url: j.receipt_url });
    tell({ type: "relay:granted", grant_id: j.grant_id });
  });
  const decline = () => run("deny", async () => { await api("/deny", { body: {} }); setDeclined(true); tell({ type: "relay:declined" }); if (opened) setTimeout(() => window.close(), 600); });

  const app = state.app.name;
  if (declined) return <main className="cx"><div className="cx-card"><div className="cx-logo" aria-hidden="true"><i /></div><h1 className="cx-title">Nothing was shared</h1><p className="cx-sub">{opened ? "You can close this window." : "You declined the request."}</p>{!opened && backTo("declined") && <div className="cx-actions"><a className="btn primary block" href={backTo("declined")!}>Back to {app}</a></div>}</div></main>;
  if (done) {
    return (
      <main className="cx">
        <div className="cx-card" role="status">
          <div className="cx-logo" aria-hidden="true"><i /></div>
          <h1 className="cx-title">Approved</h1>
          <p className="cx-sub">{app} now gets only the results listed. You can stop this at any time.</p>
          <div className="cx-block">
            <h2>Your receipts page</h2>
            <p className="sm" style={{ margin: 0 }}>It shows every operation run on your data and what was released, and lets you revoke access. There is no account, so keep this link.</p>
            <a className="cx-link" href={done.receipt_url} target="_blank" rel="noreferrer">{done.receipt_url}</a>
            <button className="btn sm" onClick={() => navigator.clipboard?.writeText(done.receipt_url)}>Copy link</button>
          </div>
          <div className="cx-actions">{opened ? <button className="btn primary block" onClick={() => window.close()}>Back to {app}</button> : backTo("granted", done.grant_id) ? <a className="btn primary block" href={backTo("granted", done.grant_id)!}>Back to {app}</a> : <p className="sm muted center">You can close this page.</p>}</div>
          <p className="cx-foot">Secured by Relay · open source · revoke anytime</p>
        </div>
      </main>
    );
  }

  return (
    <main className="cx">
      <div className="cx-card">
        <div className="cx-pair" aria-hidden="true"><span className="cx-app">{app.slice(0, 1).toUpperCase()}</span><span className="cx-dots">····</span><span className="cx-relay" /></div>
        <h1 className="cx-title">{app} wants a result from your data</h1>
        <p className="cx-sub">Through Relay. No account needed.</p>

        {state.operations.map((op) => (
          <div className="cx-block" key={op.operation}>
            <h2>{op.title}</h2>
            <p className="cx-line"><b className="tick" aria-hidden="true">✓</b><span><span className="sm muted">{app} will get: </span>{op.gets}</span></p>
            <p className="cx-line"><b className="cross" aria-hidden="true">✕</b><span><span className="sm muted">{app} will never see: </span>{op.never_sees}</span></p>
            {op.operation === "rank_options" && state.scope.candidate_sets.map((s) => <p className="cx-scope" key={s.id}>List to rank: {s.title} ({s.options.length} options)</p>)}
            {op.operation === "aggregate" && <p className="cx-scope">Totals: {state.scope.aggregates.map((a) => a.title).join(", ")}</p>}
          </div>
        ))}

        {state.needed.map((n) => (
          <div className="cx-block" key={n.kind}>
            <h2>{SOURCE_TITLE[n.kind]}</h2>
            {n.connected.map((c) => (
              <div className="cx-src" key={c.id}><span><b className="tick" aria-hidden="true">✓ </b>{c.label}</span><button onClick={() => run("remove", async () => { await api(`/sources/${c.id}`, { method: "DELETE" }); await refresh(); })}>Remove</button></div>
            ))}
            <p className="sm muted" style={{ margin: "0 0 4px" }}>{SOURCE_HINT[n.kind]}</p>
            <div className="cx-opts">
              {n.kind === "calendar" && <>
                {state.google_calendar && <a className="btn" href={`/api/oauth/google/start?token=${encodeURIComponent(token)}`}>Connect Google Calendar (busy times only)</a>}
                <label className="btn">Upload a calendar file (.ics)<input className="cx-file" type="file" accept=".ics,text/calendar" onChange={(e) => upload("upload", "calendar_ics", e.target.files?.[0])} /></label>
                <div className="cx-inline"><input type="url" aria-label="Private calendar address" placeholder="Paste a private calendar address (https://…)" value={feed} onChange={(e) => setFeed(e.target.value)} /><button className="btn sm" disabled={!feed.trim() || !!busy} onClick={() => add("feed", { kind: "calendar_feed", url: feed.trim() }).then(() => setFeed(""))}>Add</button></div>
                {!n.connected.some((x) => x.kind === "calendar_sample") && <button className="btn" disabled={!!busy} onClick={() => add("sample", { kind: "calendar_sample" })}>Use a sample calendar</button>}
              </>}
              {n.kind === "documents" && <>
                <label className="btn">Upload notes or an export (.txt, .md, .csv, .json)<input className="cx-file" type="file" accept=".txt,.md,.csv,.json,text/plain" onChange={(e) => upload("upload", "document", e.target.files?.[0])} /></label>
                {!n.connected.some((x) => x.kind === "documents_sample") && <button className="btn" disabled={!!busy} onClick={() => add("sample", { kind: "documents_sample" })}>Use sample notes</button>}
              </>}
              {n.kind === "transactions" && <>
                <label className="btn">Upload a bank export (.csv)<input className="cx-file" type="file" accept=".csv,text/csv" onChange={(e) => upload("upload", "bank_csv", e.target.files?.[0])} /></label>
                {!n.connected.some((x) => x.kind === "transactions_sample") && <button className="btn" disabled={!!busy} onClick={() => add("sample", { kind: "transactions_sample" })}>Use a sample bank history</button>}
              </>}
            </div>
          </div>
        ))}

        {hasProfiles && docsConnected > 0 && state.scope.profiles.map((p) => (
          <div className="cx-block" key={p.id}>
            <h2>{p.title}: review before sharing</h2>
            {!facts ? <p className="sm muted"><span className="spin" aria-hidden="true" /> Reading your notes…</p> : <>
              <p className="sm muted" style={{ margin: "0 0 6px" }}>These are suggestions. {app} gets exactly what you leave selected, nothing else.</p>
              {p.attributes.map((a) => (
                <label className="cx-fact" key={a.key}>
                  <span>{a.label}</span>
                  <select value={facts[p.id]?.[a.key] ?? ""} onChange={(e) => setFacts((f) => { const next = { ...(f ?? {}), [p.id]: { ...(f?.[p.id] ?? {}) } }; if (e.target.value) next[p.id][a.key] = e.target.value; else delete next[p.id][a.key]; return next; })}>
                    <option value="">Don't share</option>
                    {a.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                </label>
              ))}
            </>}
          </div>
        ))}

        <div className="cx-rowline"><label htmlFor="cx-days">Access for</label>
          <select id="cx-days" value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={1}>1 day</option><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option></select>
        </div>
        <div aria-live="polite">{error && <p className="err">{error}</p>}{busy && busy !== "suggest" && <p className="sm muted"><span className="spin" aria-hidden="true" /> Working…</p>}</div>
        <div className="cx-actions">
          <button className="btn primary block" disabled={!allConnected || !!busy || (hasProfiles && !facts)} onClick={allow}>Allow</button>
          <button className="btn block" style={{ border: 0, color: "var(--muted)" }} disabled={busy === "allow"} onClick={decline}>Not now</button>
        </div>
        {!allConnected && <p className="sm muted center" style={{ marginTop: 6 }}>Connect a source above to continue.</p>}
        <p className="cx-foot">Secured by Relay · open source · revoke anytime</p>
      </div>
    </main>
  );
}
