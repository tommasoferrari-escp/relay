import type { Metadata } from "next";
import { cookies } from "next/headers";
import { connectState } from "@/lib/connect";
import { ensureDemo } from "@/lib/demo";
import { DEVICE_COOKIE, deviceIdOf } from "@/lib/device";
import { RelayError } from "@/lib/errors";
import { ConnectClient } from "./ConnectClient";
import "./connect.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Approve access", robots: { index: false } };

export default async function ConnectPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await ensureDemo();
  try {
    const state = await connectState(token, deviceIdOf((await cookies()).get(DEVICE_COOKIE)?.value));
    return <ConnectClient token={token} initial={state} />;
  } catch (e) {
    const message = e instanceof RelayError ? e.message : "This link could not be opened.";
    return (
      <main className="cx">
        <div className="cx-card">
          <div className="cx-logo" aria-hidden="true"><i /></div>
          <h1 className="cx-title">This link can't be used</h1>
          <p className="muted center">{message}</p>
          <p className="cx-foot">Secured by Relay · open source</p>
        </div>
      </main>
    );
  }
}
