import type { Metadata } from "next";
import Link from "next/link";
import { currentAccount } from "@/lib/session";
import { TopBar } from "../components/Site";
import { logoutAction } from "./actions";
import "./console.css";

export const metadata: Metadata = { title: "Console", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const account = await currentAccount();
  return (
    <>
      <TopBar
        active="/console"
        label="Console"
        links={[["/console", "Apps"], ["/docs", "Docs"], ["/contracts", "Contracts"]]}
        end={account
          ? <form action={logoutAction}><button className="btn small c-signout">Sign out <span>({account.email})</span></button></form>
          : <Link href="/console/login" className="btn small">Sign in</Link>}
      />
      <main className="shell page console">{children}</main>
    </>
  );
}
