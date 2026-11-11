import type { Metadata } from "next";
import { cookies } from "next/headers";
import { connectState } from "@/lib/connect";
import { CONTRACTS, contractHash } from "@/lib/contracts";
import { ensureDemo } from "@/lib/demo";
import { DEVICE_COOKIE, deviceIdOf } from "@/lib/device";
import { RelayError } from "@/lib/errors";
import { Mark } from "../../components/Icon";
import { ConnectClient, type ContractFacts } from "./ConnectClient";
import "./connect.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Approve access", robots: { index: false } };

export default async function ConnectPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await ensureDemo();
  try {
    const state = await connectState(token, deviceIdOf((await cookies()).get(DEVICE_COOKIE)?.value));
    // What Relay wrote about each operation: the contract's version, fingerprint and limits, read from the contracts.
    const contracts: Record<string, ContractFacts> = {};
    for (const op of state.operations) {
      const c = CONTRACTS[op.operation];
      if (c) contracts[op.operation] = { version: c.version, hash: contractHash(op.operation), perCall: c.disclosure.max_bits_per_call, per30: c.disclosure.bits_per_30_days };
    }
    return <ConnectClient token={token} initial={state} contracts={contracts} />;
  } catch (e) {
    const message = e instanceof RelayError ? e.message : "This link could not be opened.";
    return (
      <main className="paper consent">
        <div className="consent-col">
          <header className="consent-brand"><Mark /><span>Relay</span></header>
          <div className="consent-top">
            <h1>This link can't be used</h1>
            <p className="muted">{message}</p>
          </div>
          <p className="consent-foot"><span>Secured by Relay</span><span>open source</span></p>
        </div>
      </main>
    );
  }
}
