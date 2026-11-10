import type { Metadata } from "next";
import Link from "next/link";
import { currentAccount } from "@/lib/session";
import { logoutAction } from "./actions";

export const metadata: Metadata = { title: "Console", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const account = await currentAccount();
  return (
    <>
      <div className="navline">
        <nav className="nav" aria-label="Console">
          <Link href="/" className="brand"><i aria-hidden="true" />Relay</Link>
          <Link href="/console">Apps</Link>
          <Link href="/docs">Docs</Link>
          <Link href="/contracts">Contracts</Link>
          {account && <form action={logoutAction}><button className="btn sm">Sign out ({account.email})</button></form>}
        </nav>
      </div>
      <main className="wrap">{children}</main>
    </>
  );
}
