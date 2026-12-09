import Link from "next/link";
import Script from "next/script";
import { Site } from "@/app/components/Site";
import { Icon } from "@/app/components/Icon";
import "../demo.css";

export type Step = { title: string; text: string };
/** What the person hands over today for the same purpose, and what crosses with Relay. At most eight words each. */
export type Swap = { today: string; relay: string };

/** Shared frame of a demo page: a short centred intro, today against Relay in one row, three steps, then the made-up app on a tray. */
export function DemoFrame({ kind, name, lede, swap, steps, sdk = true, children }: { kind: string; name: string; lede: string; swap?: Swap; steps: [Step, Step, Step]; sdk?: boolean; children: React.ReactNode }) {
  return (
    <Site active="/use-cases">
      {sdk ? <Script src="/sdk/relay.js" strategy="afterInteractive" /> : null}
      <header className="demo-hero">
        <Link href="/use-cases" className="demo-back"><Icon name="arrow" className="s flip" />All use cases</Link>
        <span className="chip">{kind}</span>
        <h1>{name}</h1>
        <p className="lede">{lede}</p>
      </header>
      {swap ? (
        <dl className="demo-swap">
          <div><dt><Icon name="x" className="s bad" />Today you hand over</dt><dd>{swap.today}</dd></div>
          <div className="with"><dt><Icon name="check" className="s ok" />With Relay</dt><dd>{swap.relay}</dd></div>
        </dl>
      ) : null}
      <ol className="demo-steps" aria-label="How this demo works">
        {steps.map((s, i) => (
          <li key={s.title}>
            <span className="demo-n">{i + 1}</span>
            <h3>{s.title}</h3>
            <p className="small muted">{s.text}</p>
          </li>
        ))}
      </ol>
      <p className="small muted demo-caption">{name} is made up. The Relay calls are real.</p>
      {children}
    </Site>
  );
}
