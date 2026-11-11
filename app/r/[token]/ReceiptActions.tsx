"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function ReceiptActions({ token, action, id, label }: { token: string; action: "revoke" | "disconnect"; id: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/r/${encodeURIComponent(token)}/${action}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(action === "revoke" ? { grant_id: id } : { connection_id: id }) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error?.message ?? "That did not work. Try again.");
      router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "That did not work."); } finally { setBusy(false); }
  };
  return (
    <span className="receipts-action">
      <button className="btn danger" onClick={go} disabled={busy} aria-busy={busy}>{busy && <span className="spin" aria-hidden="true" />}{label}</button>
      {error && <span className="err" role="alert">{error}</span>}
    </span>
  );
}
