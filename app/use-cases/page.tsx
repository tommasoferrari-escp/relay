import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "../components/Site";
import { Icon } from "../components/Icon";
import { Lasting } from "../components/home/Lasting";
import { UseCases } from "./UseCases";
import "../home.css";
import "../motion.css";

export const metadata: Metadata = { title: "Use cases", description: "Where one answer is enough: uses for Relay, from renting and scheduling to AI support agents." };

export default function Page() {
  return (
    <Site bare active="/use-cases">
      <div className="d-shell">
        <header className="d-hero">
          <h1>Where one answer<br />is enough</h1>
          <p className="d-sub">Sensitive data, a business that needs one fact, and a person who shares less than today.</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link href="/demo" className="btn primary big">Try a live demo</Link>
            <Link href="/playground" className="btn big">Open the playground</Link>
          </div>
        </header>

        <section className="uc-spot" aria-labelledby="spot">
          <div className="uc-spot-text">
            <span className="chip">A worked example</span>
            <h2 id="spot">Renting without sharing bank statements</h2>
            <ul className="marks">
              <li><Icon name="x" className="s bad" /><span><b>Today:</b> payslips and bank statements</span></li>
              <li><Icon name="check" className="s ok" /><span><b>With Relay:</b> an income range</span></li>
              <li><Icon name="check" className="s ok" /><span><b>For the site:</b> no documents to store</span></li>
            </ul>
            <p className="small muted">Today: an uploaded bank export, answered as a range. Live bank connections are not built yet.</p>
            <div className="row"><Link href="/demo/rent" className="btn">Try the demo<Icon name="arrow" className="s" /></Link></div>
          </div>
          <div className="uc-spot-show" aria-hidden="true">
            <div className="uc-spot-card">
              <span className="label">The rental site asks</span>
              <p>&ldquo;Is this applicant&apos;s income at least three times the rent?&rdquo;</p>
            </div>
            <div className="uc-spot-card answer">
              <span className="label">It gets back</span>
              <p>Income between €2,700 and €3,000 a month</p>
            </div>
            <ul className="marks small muted">
              <li><Icon name="x" className="s bad" />No payslips</li>
              <li><Icon name="x" className="s bad" />No account statements</li>
              <li><Icon name="x" className="s bad" />No spending history</li>
            </ul>
          </div>
        </section>

        <section className="d-sec" id="list">
          <h2 className="d-two">The uses. <span>Company names are examples, not customers.</span></h2>
          <UseCases />
        </section>

        <section className="d-sec">
          <h2 className="d-two">Some questions come back. <span>One approval lasts up to 90 days. Stop any time.</span></h2>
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
