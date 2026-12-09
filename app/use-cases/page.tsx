import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "../components/Site";
import { Icon } from "../components/Icon";
import { Lasting } from "../components/home/Lasting";
import { UseCases } from "./UseCases";
import "../home.css";
import "../motion.css";

export const metadata: Metadata = { title: "Use cases", description: "What Relay is used for: AI tools on company data, one use per team, and apps that ask people for their own data." };

export default function Page() {
  return (
    <Site bare active="/use-cases">
      <div className="d-shell">
        <header className="d-hero">
          <h1>Where one answer<br />is enough</h1>
          <p className="d-sub">One layer between data and software, with many uses. AI tools come first.</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link href="/demo/ai" className="btn primary big">Try the live demo</Link>
            <Link href="/playground" className="btn big">Open the playground</Link>
          </div>
        </header>

        <section className="uc-spot" aria-labelledby="spot">
          <div className="uc-spot-text">
            <span className="chip">The use we lead with</span>
            <h2 id="spot">AI tools on your own data</h2>
            <ul className="marks">
              <li><Icon name="x" className="s bad" /><span><b>Today:</b> the AI tool reads whole records</span></li>
              <li><Icon name="check" className="s ok" /><span><b>With Relay:</b> enough to do the job</span></li>
              <li><Icon name="check" className="s ok" /><span><b>For the company:</b> one log of every answer</span></li>
            </ul>
            <p className="small muted">Works today on sample tables. No connector has run on a real account yet.</p>
            <div className="row"><Link href="/demo/ai" className="btn">Try the demo<Icon name="arrow" className="s" /></Link></div>
          </div>
          <div className="uc-spot-show" aria-hidden="true">
            <div className="uc-spot-card">
              <span className="label">Lena asks her AI tool</span>
              <p>&ldquo;What needs my attention this week?&rdquo;</p>
            </div>
            <div className="uc-spot-card answer">
              <span className="label">The AI tool gets</span>
              <p>Between 25 and 50 customers at risk.</p>
            </div>
            <ul className="marks small muted">
              <li><Icon name="x" className="s bad" />No customer list</li>
              <li><Icon name="x" className="s bad" />No names or emails</li>
              <li><Icon name="x" className="s bad" />No exact count</li>
            </ul>
          </div>
        </section>

        <section className="d-sec" id="list">
          <h2 className="d-two">AI tools, team by team. <span>Tool names are examples, not partners.</span></h2>
          <UseCases />
          <p className="small muted">The answers shown are examples. None of this is validated with customers yet.</p>
        </section>

        <section className="d-sec" id="people">
          <h2 className="d-two">Apps that ask people. <span>One approval lasts up to 90 days. Stop any time.</span></h2>
          <UseCases people />
          <div className="d-tray"><Lasting /></div>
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
