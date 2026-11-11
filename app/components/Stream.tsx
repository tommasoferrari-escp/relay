import { Mark } from "./Icon";

/** Private details that flow towards the boundary and stop there. Sample data from the live demos. */
const HELD: string[] = [
  "Therapy session, Wed 18:00", "Pharmacy, €18.90", "marta.keller@example.com", "Job interview at Acme", "Rent, €950.00",
  "Lunch with Sam, Café Lindt", "Dating app, €29.99", "Knee still hurts on stairs", "Gift, please do not call", "Passport number",
  "Physio appointment", "Allergy letter", "Supermarket, €42.10", "Home address", "Keep trips under €400",
];
/** The answers that cross. */
const RELEASED: string[] = ["Tuesday 15:00", "Yes, refundable", "€250 to €350", "Top 3 trips", "Vegetarian"];

const LANES = 5;

/** A wide band: details drift to the boundary and dissolve; only short answers come out the other side. Pure CSS, still under reduced motion. */
export function Stream({ tall = false }: { tall?: boolean }) {
  return (
    <div className={tall ? "stream tall" : "stream"} role="img" aria-label="Private details stop at the Relay boundary. Only short answers cross.">
      <div className="stream-side stream-left" aria-hidden="true">
        {HELD.map((t, i) => (
          <span key={t} className={`stream-chip held k${Math.floor(i / LANES)}`} style={{ "--lane": i % LANES, "--dur": `${12 + (i % LANES) * 1.5}s`, "--delay": `${-(Math.floor(i / LANES) / 3) * (12 + (i % LANES) * 1.5) - (i % LANES) * 0.9}s`, "--x": `${2 + Math.floor(i / LANES) * 15}%` } as React.CSSProperties}>{t}</span>
        ))}
      </div>
      <div className="stream-wall" aria-hidden="true"><span className="stream-badge"><Mark />Relay</span></div>
      <div className="stream-side stream-right" aria-hidden="true">
        {RELEASED.map((t, i) => (
          <span key={t} className="stream-chip out" style={{ "--lane": i % LANES, "--dur": "15s", "--delay": `${-(i * 3)}s`, "--x": `${56 + (i % 2) * 16}%` } as React.CSSProperties}>{t}</span>
        ))}
      </div>
      <span className="stream-cap left" aria-hidden="true">Stays private</span>
      <span className="stream-cap right" aria-hidden="true">The answer</span>
    </div>
  );
}
