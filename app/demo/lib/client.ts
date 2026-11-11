"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export class DemoApiError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

/** Call one of the demo's own backend routes. */
export async function post<T>(path: string, data: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data), cache: "no-store" });
  } catch {
    throw new DemoApiError("network", "Could not reach the demo server. Check your connection and try again.");
  }
  const j = await res.json().catch(() => null);
  if (!res.ok) throw new DemoApiError(j?.error?.code ?? "error", j?.error?.message ?? "The request failed. Try again.");
  return j as T;
}

export const messageOf = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Try again.");

// ---------- browser storage (falls back to memory when storage is blocked) ----------
const memory = new Map<string, string>();
function read(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return memory.get(key) ?? null; }
}
function write(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { memory.set(key, value); }
}
function remove(key: string) {
  try { window.localStorage.removeItem(key); } catch { /* fall through */ }
  memory.delete(key);
}

const USER_KEY = "relay-demo-user";
/** Each visitor is their own person: one random id per browser. */
function demoUser(): string {
  const have = read(USER_KEY);
  if (have && /^[A-Za-z0-9_-]{8,80}$/.test(have)) return have;
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  const id = `visitor_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
  write(USER_KEY, id);
  return id;
}

// ---------- the Relay browser SDK (loaded from /sdk/relay.js) ----------
type Outcome = { status: "granted"; grant_id: string } | { status: "declined" } | { status: "closed" };
type RelaySdk = { open(opts: { linkToken: string | Promise<string>; fallback?: "redirect" }): Promise<Outcome> };
const sdk = (): RelaySdk | undefined => (window as unknown as { Relay?: RelaySdk }).Relay;

export type PersonalSlug = "booking" | "trips" | "coach" | "assistant";
export type ConsentPhase = "idle" | "linking" | "waiting" | "forgetting";

/** Error codes that mean the stored grant is no longer usable and the person has to approve again. */
const GONE = new Set(["grant_revoked", "grant_expired", "grant_not_found", "grant_inactive", "not_in_grant", "definition_changed", "operation_not_granted"]);
/** Link tokens live for 30 minutes. A spare one older than this is not used. */
const FRESH_MS = 20 * 60_000;

/**
 * Consent for one demo app: remembers the grant id in this browser, opens the Relay window, and can start over.
 * A spare link token is fetched ahead of time so that the Relay window can open directly inside the click,
 * which is what pop-up blockers require.
 */
export function useRelayGrant(slug: PersonalSlug) {
  const key = `relay-demo-grant-${slug}`;
  const [grantId, setGrantId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [phase, setPhase] = useState<ConsentPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const spare = useRef<{ token: string; at: number } | null>(null);
  const fetching = useRef(false);

  const newLink = useCallback(async () => {
    const r = await post<{ link_token: string }>(`/api/demo/${slug}/link`, { subject: demoUser(), origin: window.location.origin });
    return r.link_token;
  }, [slug]);

  const prefetch = useCallback(() => {
    if (fetching.current) return;
    fetching.current = true;
    newLink()
      .then((token) => { spare.current = { token, at: Date.now() }; })
      .catch(() => { /* the click path fetches again and reports the error */ })
      .finally(() => { fetching.current = false; });
  }, [newLink]);

  useEffect(() => {
    // Coming back from a full-page consent (pop-ups blocked): Relay adds the outcome to the address, which is read once and removed.
    const q = new URLSearchParams(window.location.search);
    const status = q.get("relay_status");
    const returned = q.get("relay_grant");
    if (status) {
      window.history.replaceState(null, "", window.location.pathname);
      if (status === "granted" && returned && /^gr_[A-Za-z0-9_-]{8,60}$/.test(returned)) {
        write(key, returned);
        setNotice("Approved. Press the button above to continue.");
      } else setNotice("You declined, so nothing was shared.");
    }
    const stored = read(key);
    const valid = stored && /^gr_[A-Za-z0-9_-]{8,60}$/.test(stored) ? stored : null;
    setGrantId(valid);
    setLoaded(true);
    if (!valid) prefetch();
  }, [key, prefetch]);

  /** Open the Relay consent window. Resolves to the grant id, or null when nothing was granted. Call it straight from a click. */
  const connect = useCallback(async (): Promise<string | null> => {
    setError(null);
    setNotice(null);
    const relay = sdk();
    if (!relay) {
      setError("The Relay window is not ready yet. Wait a moment, then press the button again.");
      return null;
    }
    const held = spare.current && Date.now() - spare.current.at < FRESH_MS ? spare.current : null;
    spare.current = null;
    try {
      // The window must open in the same tick as the click, so a link that is not ready yet is passed as a promise.
      const link: string | Promise<string> = held ? held.token : newLink();
      setPhase("waiting");
      let outcome: Outcome;
      try {
        outcome = await relay.open({ linkToken: link, fallback: "redirect" });
      } catch (e) {
        if (e instanceof Error && e.message === "popup_blocked") {
          if (held) spare.current = held; // unused, so the next click can open the window right away
          setError("Your browser blocked the Relay window. Allow pop-ups for this site, then press the button again.");
          return null;
        }
        throw e;
      }
      if (outcome.status === "granted") {
        write(key, outcome.grant_id);
        setGrantId(outcome.grant_id);
        return outcome.grant_id;
      }
      setNotice(outcome.status === "declined" ? "You declined, so nothing was shared." : "The Relay window was closed before you decided. Nothing was shared.");
      prefetch();
      return null;
    } catch (e) {
      setError(messageOf(e));
      return null;
    } finally {
      setPhase("idle");
    }
  }, [key, newLink, prefetch]);

  /** Revoke the grant at Relay and forget it here. Resolves to true when the page should clear its results. */
  const forget = useCallback(async (): Promise<boolean> => {
    if (!grantId) return false;
    setError(null);
    setNotice(null);
    setPhase("forgetting");
    try {
      await post(`/api/demo/${slug}/forget`, { grant_id: grantId });
    } catch (e) {
      if (!(e instanceof DemoApiError && GONE.has(e.code))) {
        setError(`The grant could not be revoked, so it was kept. ${messageOf(e)}`);
        setPhase("idle");
        return false;
      }
    }
    remove(key);
    setGrantId(null);
    setPhase("idle");
    setNotice("Started over. The grant was revoked, so this app can no longer ask Relay about you.");
    prefetch();
    return true;
  }, [grantId, key, slug, prefetch]);

  /** Turn a failed operation call into a message. Forgets the grant when Relay says it is no longer usable. */
  const explain = useCallback((e: unknown): string => {
    if (e instanceof DemoApiError && GONE.has(e.code)) {
      remove(key);
      setGrantId(null);
      prefetch();
      return `${e.message.replace(/\.+$/, "")}. Press the button again to approve again.`;
    }
    return messageOf(e);
  }, [key, prefetch]);

  return { grantId, loaded, phase, error, notice, connect, forget, explain };
}
export type Consent = ReturnType<typeof useRelayGrant>;

// ---------- small formatting helpers shared by the demo pages ----------
const num = (n: number) => n.toLocaleString("en-GB");
/** A bucketed total in words: "between 250 and 350", "over 500", "under 150". */
export function rangeWords(r: { bucket: number; from: number | null; to: number | null }): string {
  if (r.bucket < 0) return "too few to show";
  if (r.from === null && r.to !== null) return `under ${num(r.to)}`;
  if (r.from !== null && r.to === null) return `over ${num(r.from)}`;
  if (r.from !== null && r.to !== null) return `between ${num(r.from)} and ${num(r.to)}`;
  return "not known";
}
export const capital = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
