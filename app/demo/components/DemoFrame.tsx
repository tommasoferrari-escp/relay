import Link from "next/link";
import Script from "next/script";
import { Site } from "@/app/components/Site";

export type Step = { title: string; text: string };

/** Shared frame of a demo page: navigation, title, the three-step explainer, then the demo itself. */
export function DemoFrame({ kind, name, lede, steps, sdk = true, children }: { kind: string; name: string; lede: string; steps: [Step, Step, Step]; sdk?: boolean; children: React.ReactNode }) {
  return (
    <Site active="/demo">
      {sdk ? <Script src="/sdk/relay.js" strategy="afterInteractive" /> : null}
      <p className="eyebrow"><Link href="/demo">Demos</Link> / {kind}</p>
      <h1>{name}</h1>
      <p className="lede">{lede}</p>
      <ol className="grid g3" aria-label="How this demo works" style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {steps.map((s, i) => (
          <li className="card" key={s.title}>
            <p className="lab">{i + 1}. {s.title}</p>
            <p>{s.text}</p>
          </li>
        ))}
      </ol>
      <p className="sm muted" style={{ marginTop: 10 }}>{name} is a made-up company. The calls to Relay on this page are real.</p>
      {children}
    </Site>
  );
}
