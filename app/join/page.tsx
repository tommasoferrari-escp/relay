import type { Metadata } from "next";
import Link from "next/link";
import { JoinForm } from "./JoinForm";
import "./join.css";

export const metadata: Metadata = { title: "Try a demo, join the waiting list" };

const DEMOS = [
  { href: "/demo/booking", name: "Luma Tutoring", what: "A tutoring site finds lesson times" },
  { href: "/demo/trips", name: "Weekender", what: "A travel site ranks its trips for you" },
  { href: "/demo/coach", name: "Pennywise", what: "A budgeting coach sees rough totals" },
  { href: "/demo/assistant", name: "Fernweh Assistant", what: "An AI assistant gets the facts you tick" },
  { href: "/demo/support", name: "Northwind Support", what: "An AI support agent checks an order" },
];

export default function Page() {
  return (
    <main className="join">
      <Link href="/" className="join-logo"><img src="/img/relay-lockup.svg" alt="Relay" width={101} height={32} /></Link>
      <h1>Share the answer, not your data.</h1>

      <section className="join-card join-list">
        <h2>Join the waiting list</h2>
        <p>Be the first to hear when Relay opens up.</p>
        <JoinForm />
      </section>

      <section>
        <h2>Try a demo</h2>
        <p>Each one takes about two minutes. No account needed.</p>
        <ul className="join-demos">
          {DEMOS.map((d) => (
            <li key={d.href}>
              <Link href={d.href}><span><b>{d.name}</b><span>{d.what}</span></span><span aria-hidden="true">→</span></Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
