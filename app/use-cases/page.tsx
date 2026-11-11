import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "../components/Site";
import { Icon } from "../components/Icon";
import { Lasting } from "../components/home/Lasting";
import { UseCases } from "./UseCases";
import "../home.css";
import "../motion.css";

export const metadata: Metadata = { title: "Use cases", description: "Where one answer is enough: uses for Relay, from scheduling and renting to AI support agents." };

export default function Page() {
  return (
    <Site bare active="/use-cases">
      <div className="d-shell">
        <header className="d-hero">
          <h1>Connect once.<br />Answer for months.</h1>
          <p className="d-sub">Most apps don&apos;t need your data once. They need a small answer again and again. One approval covers every later question, until the person stops it.</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link href="/demo" className="btn primary big">Try a live demo</Link>
            <Link href="/playground" className="btn big">Open the playground</Link>
          </div>
        </header>

        <div className="d-tray"><Lasting /></div>

        <section className="d-sec">
          <h2 className="d-two">Why lasting connections matter. <span>For the person, for the business, and for us.</span></h2>
          <div className="d-claims">
            <div><h3>For the person</h3><ul className="marks muted"><li><Icon name="check" className="s ok" />Approve once instead of re-uploading documents</li><li><Icon name="check" className="s ok" />A receipt for every later answer</li><li><Icon name="check" className="s ok" />One button ends it</li></ul></div>
            <div><h3>For the business</h3><ul className="marks muted"><li><Icon name="check" className="s ok" />Answers stay current without asking again</li><li><Icon name="check" className="s ok" />No personal data to store, secure or delete</li><li><Icon name="check" className="s ok" />A monthly limit that reviewers can read</li></ul></div>
            <div><h3>For Relay</h3><ul className="marks muted"><li><Icon name="check" className="s ok" />Priced per active connection per month, not per one-off check</li><li><Icon name="check" className="s ok" />A connection that keeps answering keeps earning</li><li><Icon name="lock" className="s" />Billing is not built yet; plans are by agreement</li></ul></div>
          </div>
        </section>

        <section className="d-sec" id="list">
          <h2 className="d-two">Where one answer is enough. <span>Fifteen uses we see. The company names show where the pattern fits; none is a customer or partner.</span></h2>
          <UseCases />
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
