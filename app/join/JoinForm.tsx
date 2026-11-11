"use client";
import { useState } from "react";

export function JoinForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("busy");
    setError("");
    try {
      const res = await fetch("/api/waitlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, source: "join" }) });
      if (res.ok) return setState("done");
      const data = await res.json().catch(() => null);
      setError(data?.error?.message ?? "That did not work. Please try again.");
    } catch {
      setError("No connection. Please try again.");
    }
    setState("idle");
  }

  if (state === "done") return <p className="join-done" role="status">You are on the list. We will write when there is news.</p>;
  return (
    <form className="join-form" onSubmit={submit}>
      <label htmlFor="join-email">Email address</label>
      <div className="join-row">
        <input id="join-email" type="email" name="email" autoComplete="email" inputMode="email" required maxLength={200} placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button type="submit" disabled={state === "busy"}>{state === "busy" ? "Adding…" : "Join"}</button>
      </div>
      {error && <p className="join-error" role="alert">{error}</p>}
      <p className="join-note">We only use it to send you news about Relay.</p>
    </form>
  );
}
