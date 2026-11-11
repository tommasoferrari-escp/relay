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
          <p className="d-sub">Most apps ask for far more data than they need. Here are fifteen places where a small answer does the job.</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link href="/demo" className="btn primary big">Try a live demo</Link>
            <Link href="/playground" className="btn big">Open the playground</Link>
          </div>
        </header>

        <section className="uc-spot" aria-labelledby="spot">
          <div className="uc-spot-text">
            <span className="chip">A worked example</span>
            <h2 id="spot">Renting a flat without handing over your bank statements</h2>
            <p className="muted">A rental site needs to know one thing: can this applicant afford the rent? Today that means uploading payslips and statements for a stranger to read.</p>
            <ul className="marks">
              <li><Icon name="check" className="s ok" />The applicant connects their bank history through Relay</li>
              <li><Icon name="check" className="s ok" />The rental site asks one question about income</li>
              <li><Icon name="check" className="s ok" />It gets the answer, and never sees a single payment</li>
            </ul>
            <p className="small muted">What works today: a bank export uploaded by the applicant, answered as an income range. A live bank connection through open banking and a plain yes or no are not built yet.</p>
            <div className="row"><Link href="/demo/coach" className="btn">Try the closest demo<Icon name="arrow" className="s" /></Link></div>
          </div>
          <div className="uc-spot-show" aria-hidden="true">
            <div className="uc-spot-card">
              <span className="label">The rental site asks</span>
              <p>&ldquo;Is this applicant&apos;s income at least three times the rent?&rdquo;</p>
            </div>
            <div className="uc-spot-card answer">
              <span className="label">It gets back</span>
              <p>Income between €2,500 and €3,500 a month</p>
            </div>
            <ul className="marks small muted">
              <li><Icon name="x" className="s bad" />No payslips</li>
              <li><Icon name="x" className="s bad" />No account statements</li>
              <li><Icon name="x" className="s bad" />No list of what the applicant buys</li>
            </ul>
          </div>
        </section>

        <section className="d-sec" id="list">
          <h2 className="d-two">Fifteen uses. <span>The company names show where the pattern fits; none is a customer or partner.</span></h2>
          <UseCases />
        </section>

        <section className="d-sec">
          <h2 className="d-two">Some questions come back. <span>A person can approve an app for 1, 7, 30 or 90 days. Until then the app can ask again without a new window, every answer is recorded, and the person can end it at any time.</span></h2>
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
