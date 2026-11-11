import Link from "next/link";
import Script from "next/script";
import { Site } from "@/app/components/Site";
import "../demo.css";

export type Step = { title: string; text: string };

/** Shared frame of a demo page: navigation, title, the three-step explainer, then the demo itself. */
export function DemoFrame({ kind, name, lede, steps, sdk = true, children }: { kind: string; name: string; lede: string; steps: [Step, Step, Step]; sdk?: boolean; children: React.ReactNode }) {
  return (
    <Site active="/demo">
      {sdk ? <Script src="/sdk/relay.js" strategy="afterInteractive" /> : null}
      <header className="page-head demo-head">
        <div className="stack">
          <h1>{name}</h1>
          <p className="lede">{lede}</p>
          <div className="row small">
            <span className="chip">{kind}</span>
            <Link href="/demo">Back to all demos</Link>
          </div>
        </div>
        <ol className="ruled demo-steps" aria-label="How this demo works">
          {steps.map((s) => (
            <li key={s.title}>
              <h3>{s.title}</h3>
              <p className="small muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </header>
      <p className="small muted demo-caption">{name} is a made-up company. The calls to Relay on this page are real.</p>
      {children}
    </Site>
  );
}
