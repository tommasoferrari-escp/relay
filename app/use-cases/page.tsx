import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "../components/Site";
import { Icon } from "../components/Icon";
import { Lasting } from "../components/home/Lasting";
import { UseCases } from "./UseCases";
import "../home.css";
import "../motion.css";

export const metadata: Metadata = { title: "Use cases", description: "Six uses for Relay, one per team: what each AI agent learns from your tools, and what stays inside." };

export default function Page() {
  return (
    <Site bare active="/use-cases">
      <div className="d-shell">
        <header className="d-hero">
          <h1>Where one answer<br />is enough</h1>
          <p className="d-sub">Six teams, the tools they use, and the one answer each agent needs.</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link href="/demo/support" className="btn primary big">Try the live demo</Link>
            <Link href="/playground" className="btn big">Open the playground</Link>
          </div>
        </header>

        <section className="uc-spot" aria-labelledby="spot">
          <div className="uc-spot-text">
            <span className="chip">A worked example</span>
            <h2 id="spot">Support agents without the customer record</h2>
            <ul className="marks">
              <li><Icon name="x" className="s bad" /><span><b>Today:</b> the agent reads the whole record</span></li>
              <li><Icon name="check" className="s ok" /><span><b>With Relay:</b> yes or no, with a reason</span></li>
              <li><Icon name="check" className="s ok" /><span><b>For the company:</b> one log of every answer</span></li>
            </ul>
            <p className="small muted">Works today on sample tables. No connector has run on a real account yet.</p>
            <div className="row"><Link href="/demo/support" className="btn">Try the demo<Icon name="arrow" className="s" /></Link></div>
          </div>
          <div className="uc-spot-show" aria-hidden="true">
            <div className="uc-spot-card">
              <span className="label">The support agent asks</span>
              <p>&ldquo;Can order NW-1001 be refunded?&rdquo;</p>
            </div>
            <div className="uc-spot-card answer">
              <span className="label">It gets back</span>
              <p>Yes. Delivered in the last 30 days.</p>
            </div>
            <ul className="marks small muted">
              <li><Icon name="x" className="s bad" />No name or email</li>
              <li><Icon name="x" className="s bad" />No address</li>
              <li><Icon name="x" className="s bad" />No order notes</li>
            </ul>
          </div>
        </section>

        <section className="d-sec" id="list">
          <h2 className="d-two">One use per team. <span>Tool names are examples, not partners.</span></h2>
          <UseCases />
          <p className="small muted">The answers shown are examples. None of this is validated with customers yet.</p>
        </section>

        <section className="d-sec" id="people">
          <h2 className="d-two">People can approve too. <span>One approval lasts up to 90 days. Stop any time.</span></h2>
          <div className="d-tray"><Lasting /></div>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link href="/demo/rent" className="btn">Renting demo</Link>
            <Link href="/demo/loan" className="btn">Loan demo</Link>
            <Link href="/demo/insurance" className="btn">Insurance demo</Link>
            <Link href="/demo/booking" className="btn">Booking demo</Link>
          </div>
        </section>

        <section className="d-end">
          <h2>Want to try your own tools?</h2>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link href="/console" className="btn primary big">Open the console</Link>
            <Link href="/docs" className="btn big">Read the docs</Link>
          </div>
        </section>
      </div>
    </Site>
  );
}
