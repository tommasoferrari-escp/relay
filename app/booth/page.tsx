import type { Metadata } from "next";
import QRCode from "qrcode";
import { appUrl } from "@/lib/env";
import { Mark } from "../components/Icon";
import { HeroScene } from "../components/HeroScene";
import { Stream } from "../components/Stream";
import { LiveCount } from "../components/LiveCount";
import { BoothControls } from "./BoothControls";
import "../home.css";
import "../motion.css";
import "./booth.css";

export const metadata: Metadata = { title: "Booth screen", robots: { index: false } };
export const dynamic = "force-dynamic";

/** A full-screen loop for an unattended monitor: the story in one view, a code to try the demos on a phone, live counters. */
export default async function Booth() {
  const base = (process.env.BOOTH_URL || appUrl()).replace(/\/+$/, "");
  const url = `${base}/demo`;
  // A code must be dark on light to scan reliably, so these two colours are fixed and not themed.
  const qr = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#111417", light: "#ffffff" } });
  return (
    <main className="booth">
      <BoothControls />
      <header className="booth-top">
        <span className="booth-brand"><Mark />Relay</span>
        <span className="booth-live"><LiveCount every={4000} /></span>
      </header>
      <div className="booth-main">
        <div className="booth-copy">
          <h1>Let AI use your data without handing it over.</h1>
          <p className="booth-lede">Apps and AI assistants ask Relay a question. Relay looks at the data privately and sends back only the answer.</p>
          <div className="booth-qr">
            <div className="booth-qr-code" role="img" aria-label={`QR code for ${url}`} dangerouslySetInnerHTML={{ __html: qr }} />
            <div className="booth-qr-text">
              <strong>Try it on your phone</strong>
              <span>Scan, pick a demo, and see what crosses.</span>
              <span className="measured">{url.replace(/^https?:\/\//, "")}</span>
            </div>
          </div>
        </div>
        <HeroScene count={5} kiosk />
      </div>
      <div className="booth-stream"><Stream tall /></div>
    </main>
  );
}
