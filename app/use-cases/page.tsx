import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "../components/Site";
import { Icon } from "../components/Icon";
import { Lasting } from "../components/home/Lasting";
import { UseCases } from "./UseCases";
import "../home.css";
import "../motion.css";

export const metadata: Metadata = { title: "Use cases", description: "Where one answer is enough: uses for Relay, from AI support, sales and HR agents to renting and scheduling." };

export default function Page() {
  return (
    <Site bare active="/use-cases">
      <div className="d-shell">
        <header className="d-hero">
          <h1>Where one answer<br />is enough</h1>
          <p className="d-sub">What each AI agent needs to know about your records, and nothing more.</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link href="/demo/support" className="btn primary big">Try the agent demo</Link>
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
          <h2 className="d-two">The uses. <span>Company names are examples, not customers.</span></h2>
          <UseCases />
        </section>

        <section className="d-sec">
          <h2 className="d-two">People can approve too. <span>One approval lasts up to 90 days. Stop any time.</span></h2>
          <div className="d-tray"><Lasting /></div>
        </section>

        <section className="d-end">
          <h2>Have a use we missed?</h2>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link href="/playground" className="btn primary big">Try it in the playground</Link>
            <Link href="/docs" className="btn big">Read the docs</Link>
          </div>
        </section>
      </div>
    </Site>
  );
}
