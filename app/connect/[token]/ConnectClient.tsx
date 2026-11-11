"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon, Mark, type IconName } from "../../components/Icon";

type Con = { id: string; kind: string; label: string };
type State = {
  app: { name: string; logo?: string | null; hide_relay?: boolean };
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
  live: { microsoft: boolean; bank: boolean; github: boolean; stripe: boolean };
};
type Facts = Record<string, Record<string, string>>;
/** What Relay wrote about one operation: contract version, fingerprint and limits. Read on the server from the contracts. */
export type ContractFacts = { version: string; hash: string; perCall: number; per30: number };

const SOURCE_TITLE = { calendar: "Your calendar", documents: "Your documents", transactions: "Your bank history" } as const;
const SOURCE_HINT = {
  calendar: "Only busy and free times are read.",
  documents: "Read inside Relay. The app never gets them.",
  transactions: "Merchant names are dropped. The app never gets rows.",
} as const;
const SOURCE_ICON: Record<keyof typeof SOURCE_TITLE, IconName> = { calendar: "calendar", documents: "file", transactions: "bank" };
/** Countries whose banks can be connected. The server holds the same list and decides. */
const COUNTRIES = ["AT", "BE", "DE", "DK", "EE", "ES", "FI", "FR", "IE", "IT", "LT", "LU", "LV", "NL", "NO", "PL", "PT", "SE"];
const countryName = (code: string) => { try { return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code; } catch { return code; } };

/** The header shows the company's own logo when it has set one, and Relay's mark otherwise. */
const Brand = ({ app }: { app: State["app"] }) => app.logo
  ? <div className="apv-brand"><img src={app.logo} alt="" /><span>{app.name}</span></div>
  : <div className="apv-brand"><Mark /><span>Relay</span></div>;
const Foot = ({ app }: { app: State["app"] }) => <p className="apv-foot">{app.hide_relay ? null : <span>Secured by Relay</span>}<span>revoke anytime</span></p>;

export function ConnectClient({ token, initial, contracts }: { token: string; initial: State; contracts?: Record<string, ContractFacts> }) {
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [days, setDays] = useState(30);
  const [facts, setFacts] = useState<Facts | null>(null);
  const [feed, setFeed] = useState("");
  const [stripeKey, setStripeKey] = useState("");
  const [bank, setBank] = useState<{ open: boolean; country: string; banks: string[]; name: string }>({ open: false, country: "", banks: [], name: "" });
  const [done, setDone] = useState<{ grant_id: string; receipt_url: string } | null>(null);
  const [declined, setDeclined] = useState(false);
  const [step, setStep] = useState(0);
  const [more, setMore] = useState(false);
  const [opened, setOpened] = useState(true); // true when another window opened this one and is waiting for the answer
  const host = useRef<Window | null>(null); // the window waiting for the answer: the opener of a pop-up, or the page that embeds this dialog
  useEffect(() => {
    host.current = window.opener ?? (window.parent !== window ? window.parent : null);
    setOpened(!!host.current);
  }, []);
  const closeSelf = () => { if (window.parent !== window) { try { window.parent.postMessage({ type: "relay:close" }, state.origin); } catch { /* host gone */ } } else window.close(); };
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
    if (!res.ok) throw new Error(j?.error?.message ?? "Something went wrong. Try again.");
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
    if (file.size > 4_000_000) { setError("That file is over 4 MB."); return; }
    void run(label, async () => { await api("/sources", { body: { kind, name: file.name, text: await file.text(), timezone: tz.current } }); await refresh(); });
  };

  const live = (provider: string, extra = "") => `/api/oauth/${provider}/start?token=${encodeURIComponent(token)}${extra}`;
  const pickCountry = (country: string) => {
    setBank({ open: true, country, banks: [], name: "" });
    if (country) void run("banks", async () => { const j = await api(`/banks?country=${country}`); setBank((b) => (b.country === country ? { ...b, banks: j.banks ?? [] } : b)); });
  };
  // Back from a sign-in page without having connected anything.
  useEffect(() => { if (new URLSearchParams(window.location.search).get("notice")) setError("Nothing was connected."); }, []);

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

  const tell = (msg: Record<string, unknown>) => { try { host.current?.postMessage(msg, state.origin); } catch { /* host gone */ } };
  const allow = () => run("allow", async () => {
    const j = await api("/approve", { body: { days, facts: facts ?? undefined, timezone: tz.current } });
    setDone({ grant_id: j.grant_id, receipt_url: j.receipt_url });
    tell({ type: "relay:granted", grant_id: j.grant_id });
  });
  const decline = () => run("deny", async () => { await api("/deny", { body: {} }); setDeclined(true); tell({ type: "relay:declined" }); if (opened) setTimeout(closeSelf, 900); });

  const app = state.app.name;
  if (declined) {
    return (
      <main className="paper apv">
        <div className="apv-col">
          <Brand app={state.app} />
          <div className="apv-top">
            <h1>Nothing was shared</h1>
            <p className="muted">{opened ? "You can close this window." : "You declined the request."}</p>
          </div>
          {!opened && backTo("declined") && <div className="apv-bar apv-end"><a className="btn primary block" href={backTo("declined")!}>Back to {app}</a></div>}
        </div>
      </main>
    );
  }
  if (done) {
    return (
      <main className="paper apv">
        <div className="apv-col" role="status">
          <Brand app={state.app} />
          <div className="apv-top">
            <span className="apv-done"><Icon name="check" /></span>
            <h1>Approved</h1>
            <p className="muted">Keep this receipts link: it shows every answer and stops sharing.</p>
          </div>
          <section className="apv-sec">
            <a className="well measured instrument apv-link" href={done.receipt_url} target="_blank" rel="noreferrer">{done.receipt_url}</a>
            <div><button className="btn" onClick={() => navigator.clipboard?.writeText(done.receipt_url)}><Icon name="copy" className="s" />Copy link</button></div>
          </section>
          <div className="apv-bar apv-end">{opened ? <button className="btn primary block" onClick={closeSelf}>Back to {app}</button> : backTo("granted", done.grant_id) ? <a className="btn primary block" href={backTo("granted", done.grant_id)!}>Back to {app}</a> : <p className="small muted">You can close this page.</p>}</div>
          <Foot app={state.app} />
        </div>
      </main>
    );
  }

  const steps = ["deal", "source", ...(hasProfiles ? ["review"] : []), "allow"] as const;
  const at = Math.min(step, steps.length - 1);
  const name = steps[at];
  const canNext = name === "deal" ? true : name === "source" ? allConnected : name === "review" ? !!facts : false;
  const sources = state.needed.flatMap((n) => n.connected.map((c) => c.label));

  return (
    <main className="paper apv">
      <div className="apv-col">
        <div className="apv-head">
          <Brand app={state.app} />
          <ol className="apv-dots" aria-label={`Step ${at + 1} of ${steps.length}`}>{steps.map((k, i) => <li key={k} className={i === at ? "on" : i < at ? "done" : undefined} />)}</ol>
          <button type="button" className="btn quiet small" disabled={busy === "allow"} onClick={decline}>Not now</button>
        </div>

        <div className="apv-body" key={name}>
          {name === "deal" && <>
            <div className="apv-top">
              <h1>{app} wants an answer, not your data</h1>
              <p className="muted">You decide. No account needed.</p>
            </div>
            {state.operations.map((op) => {
              const k = contracts?.[op.operation];
              return (
                <section className="apv-card" key={op.operation} aria-label={op.title}>
                  <ul className="apv-deal">
                    <li className="gets"><Icon name="check" className="ok" /><span><span className="apv-k">{app} gets</span>{op.gets}</span></li>
                    <li className="never"><Icon name="x" className="bad" /><span><span className="apv-k">It never sees</span>{op.never_sees}</span></li>
                    {op.operation === "rank_options" && state.scope.candidate_sets.map((s) => <li className="small muted" key={s.id}><Icon name="info" className="s" /><span>Ranks: {s.title} ({s.options.length} options)</span></li>)}
                    {op.operation === "aggregate" && <li className="small muted"><Icon name="info" className="s" /><span>Totals: {state.scope.aggregates.map((a) => a.title).join(", ")}</span></li>}
                  </ul>
                  {k && (
                    <details className="apv-fine">
                      <summary>Fine print</summary>
                      <p className="small muted">&ldquo;{op.title}&rdquo;: public, fixed rules and a cap on what {app} learns.</p>
                      <p className="apv-facts measured instrument">
                        <span>Contract v{k.version} {k.hash}</span>
                        <span>{k.perCall} bits an answer, {k.per30.toLocaleString("en")} per 30 days</span>
                      </p>
                    </details>
                  )}
                </section>
              );
            })}
          </>}

          {name === "source" && <>
            <div className="apv-top">
              <h1>Pick a source</h1>
              <p className="muted">{app} never receives what you pick.</p>
            </div>
            {state.needed.map((n) => (
              <section className="apv-sec" key={n.kind}>
                <h2><Icon name={SOURCE_ICON[n.kind]} />{SOURCE_TITLE[n.kind]}</h2>
                <p className="small muted">{SOURCE_HINT[n.kind]}</p>
                <ul className="apv-list">
                  {n.connected.map((c) => (
                    <li className="apv-src" key={c.id}><Icon name="check" className="person" /><span>{c.label}</span><button className="btn quiet" onClick={() => run("remove", async () => { await api(`/sources/${c.id}`, { method: "DELETE" }); await refresh(); })}>Remove</button></li>
                  ))}
                  {(n.connected.length === 0 || more) && n.kind === "calendar" && <>
                    {state.google_calendar && <li><a className="apv-opt" href={`/api/oauth/google/start?token=${encodeURIComponent(token)}`}><Icon name="calendar" /><span>Connect Google Calendar</span><Icon name="arrow" className="s" /></a></li>}
                    {state.live.microsoft && <li><a className="apv-opt" href={live("microsoft")}><Icon name="calendar" /><span>Connect Outlook calendar</span><Icon name="arrow" className="s" /></a></li>}
                    <li><label className="apv-opt"><Icon name="file" /><span>Upload a .ics file</span><Icon name="arrow" className="s" /><input type="file" accept=".ics,text/calendar" onChange={(e) => upload("upload", "calendar_ics", e.target.files?.[0])} /></label></li>
                    <li><div className="apv-feed"><Icon name="lock" /><input type="url" aria-label="Private calendar address" placeholder="Private calendar address (https://…)" value={feed} onChange={(e) => setFeed(e.target.value)} /><button className="btn" disabled={!feed.trim() || !!busy} onClick={() => add("feed", { kind: "calendar_feed", url: feed.trim() }).then(() => setFeed(""))}>Add</button></div></li>
                    {!n.connected.some((x) => x.kind === "calendar_sample") && <li><button className="apv-opt" disabled={!!busy} onClick={() => add("sample", { kind: "calendar_sample" })}><Icon name="database" /><span>Use a sample calendar</span><Icon name="arrow" className="s" /></button></li>}
                  </>}
                  {(n.connected.length === 0 || more) && n.kind === "documents" && <>
                    {state.live.github && <li><a className="apv-opt" href={live("github")}><Icon name="key" /><span>Connect GitHub</span><Icon name="arrow" className="s" /></a></li>}
                    <li><label className="apv-opt"><Icon name="file" /><span>Upload a document (.txt, .md, .csv, .json)</span><Icon name="arrow" className="s" /><input type="file" accept=".txt,.md,.csv,.json,text/plain" onChange={(e) => upload("upload", "document", e.target.files?.[0])} /></label></li>
                    {!n.connected.some((x) => x.kind === "documents_sample") && <li><button className="apv-opt" disabled={!!busy} onClick={() => add("sample", { kind: "documents_sample" })}><Icon name="database" /><span>Use sample documents</span><Icon name="arrow" className="s" /></button></li>}
                  </>}
                  {(n.connected.length === 0 || more) && n.kind === "transactions" && <>
                    {state.live.bank && (bank.open
                      ? <li><div className="apv-feed apv-bank"><Icon name="bank" />
                          <div>
                            <select aria-label="Country" value={bank.country} onChange={(e) => pickCountry(e.target.value)}><option value="">Country</option>{COUNTRIES.map((c) => <option key={c} value={c}>{countryName(c)}</option>)}</select>
                            <select aria-label="Bank" value={bank.name} disabled={!bank.banks.length} onChange={(e) => setBank((b) => ({ ...b, name: e.target.value }))}><option value="">{bank.country && busy === "banks" ? "Loading…" : "Bank"}</option>{bank.banks.map((b) => <option key={b} value={b}>{b}</option>)}</select>
                          </div>
                          {bank.name ? <a className="btn" href={live("bank", `&country=${bank.country}&bank=${encodeURIComponent(bank.name)}`)}>Continue</a> : <button className="btn" disabled>Continue</button>}
                        </div></li>
                      : <li><button className="apv-opt" disabled={!!busy} onClick={() => setBank((b) => ({ ...b, open: true }))}><Icon name="bank" /><span>Connect your bank</span><Icon name="arrow" className="s" /></button></li>)}
                    {state.live.stripe && <li><div className="apv-feed"><Icon name="key" /><input type="password" autoComplete="off" aria-label="Stripe restricted key, read-only" placeholder="Stripe read-only key (rk_…)" value={stripeKey} onChange={(e) => setStripeKey(e.target.value)} /><button className="btn" disabled={!stripeKey.trim() || !!busy} onClick={() => add("stripe", { kind: "stripe_key", key: stripeKey.trim() }).then(() => setStripeKey(""))}>Add</button></div></li>}
                    <li><label className="apv-opt"><Icon name="file" /><span>Upload a bank .csv</span><Icon name="arrow" className="s" /><input type="file" accept=".csv,text/csv" onChange={(e) => upload("upload", "bank_csv", e.target.files?.[0])} /></label></li>
                    {!n.connected.some((x) => x.kind === "transactions_sample") && <li><button className="apv-opt" disabled={!!busy} onClick={() => add("sample", { kind: "transactions_sample" })}><Icon name="database" /><span>Use a sample bank history</span><Icon name="arrow" className="s" /></button></li>}
                  </>}
                </ul>
                {n.connected.length > 0 && !more && <div><button type="button" className="btn quiet small" onClick={() => setMore(true)}>Add another source</button></div>}
              </section>
            ))}
          </>}

          {name === "review" && <>
            {hasProfiles && docsConnected > 0 && state.scope.profiles.map((p) => (
              <section className="apv-sec" key={p.id}>
                <h2>{p.title}: review before sharing</h2>
                {!facts ? <p className="small muted apv-status"><span className="spin" aria-hidden="true" /> Reading your documents…</p> : <>
                  <p className="small muted">Suggestions. {app} gets only what you leave selected.</p>
                  {p.attributes.map((a) => (
                    <label className="field" key={a.key}>
                      <span>{a.label}</span>
                      <select value={facts[p.id]?.[a.key] ?? ""} onChange={(e) => setFacts((f) => { const next = { ...(f ?? {}), [p.id]: { ...(f?.[p.id] ?? {}) } }; if (e.target.value) next[p.id][a.key] = e.target.value; else delete next[p.id][a.key]; return next; })}>
                        <option value="">Don't share</option>
                        {a.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                      </select>
                    </label>
                  ))}
                </>}
              </section>
            ))}
          </>}

          {name === "allow" && <>
            <div className="apv-top">
              <h1>Allow {app}?</h1>
              <p className="muted">You can stop it anytime.</p>
            </div>
            <section className="apv-card" aria-label="Summary">
              <ul className="apv-deal">
                {state.operations.map((op) => <li className="gets" key={op.operation}><Icon name="check" className="ok" /><span><span className="apv-k">{app} gets</span>{op.gets}</span></li>)}
                <li className="never"><Icon name="lock" /><span><span className="apv-k">Answered from</span>{sources.join(", ") || "Nothing picked yet"}</span></li>
              </ul>
            </section>
            <section className="apv-sec">
              <h2 id="cx-days">For how long?</h2>
              <div className="apv-days" role="group" aria-labelledby="cx-days">
                {[[1, "1 day"], [7, "7 days"], [30, "30 days"], [90, "90 days"]].map(([d, t]) => (
                  <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d as number)}>{t}</button>
                ))}
              </div>
            </section>
          </>}
        </div>

        <div className="apv-bar">
          <div aria-live="polite">{error && <p className="err">{error}</p>}{busy && busy !== "suggest" && busy !== "banks" && <p className="small muted apv-status"><span className="spin" aria-hidden="true" /> Working…</p>}</div>
          <div className={at === 0 ? "apv-actions one" : "apv-actions"}>
            {at > 0 && <button type="button" className="btn block" disabled={busy === "allow"} onClick={() => { setError(null); setStep(at - 1); }}>Back</button>}
            {name === "allow"
              ? <button type="button" className="btn primary block" disabled={!allConnected || !!busy || (hasProfiles && !facts)} aria-busy={busy === "allow"} onClick={allow}>Allow</button>
              : <button type="button" className="btn primary block" disabled={!canNext || !!busy} onClick={() => { setError(null); setMore(false); setStep(at + 1); }}>Continue</button>}
          </div>
        </div>
        <Foot app={state.app} />
      </div>
    </main>
  );
}
