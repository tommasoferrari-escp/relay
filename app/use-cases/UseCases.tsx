import Link from "next/link";
import { Icon, type IconName } from "../components/Icon";

type Case = {
  team: string; tools: string; icon: IconName; tone: string;
  question: string; answer: string; stays: [string, string, string];
  status: "live" | "pack" | "sample"; demo?: string;
};

/**
 * Six uses, one per team most small companies have. Each passes the two-sided test in DESIGN.md: the records are sensitive,
 * the agent needs one answer from them, and today it would be handed the whole record. The tools are named because the
 * ready-made questions in lib/packs.ts are written for them; no tool maker is a customer or partner, and none of these
 * questions has run with a real account yet.
 */
const CASES: Case[] = [
  { team: "Support", tools: "Shopify, Stripe", icon: "database", tone: "blue", question: "Can this order be refunded?", answer: "Yes. Delivered in the last 30 days.",
    stays: ["Customer name and email", "Delivery address", "Card and payment details"], status: "live", demo: "/demo/support" },
  { team: "Finance", tools: "Stripe", icon: "bank", tone: "green", question: "Is this invoice paid?", answer: "No. Open, due on 14 January.",
    stays: ["Other invoices and amounts", "Bank and card details", "The customer list"], status: "pack" },
  { team: "Sales", tools: "HubSpot", icon: "person", tone: "violet", question: "Is this lead already a customer?", answer: "Yes.",
    stays: ["The rest of the CRM", "Deal values", "Call notes and emails"], status: "pack" },
  { team: "Operations", tools: "Shopify", icon: "calendar", tone: "amber", question: "Has this order shipped?", answer: "Shipped. Ordered on 2 December.",
    stays: ["Delivery address", "Items and prices", "Customer contact details"], status: "pack" },
  { team: "HR", tools: "Personio", icon: "file", tone: "rose", question: "Does this person work here now?", answer: "Yes.",
    stays: ["Salary", "Sick days and leave", "The personnel file"], status: "pack" },
  { team: "Outside partners", tools: "Your database", icon: "key", tone: "blue", question: "How many customers are at risk?", answer: "Between 25 and 50.",
    stays: ["The customer list", "Any single customer", "The exact number"], status: "sample" },
];

const STATUS: Record<Case["status"], string> = {
  live: "Live demo on sample data",
  pack: "Ready-made, no real account yet",
  sample: "Works on sample tables",
};

/**
 * The four uses where a person approves an app themselves. Each has a live demo on sample data.
 */
const PEOPLE: Case[] = [
  { team: "Renting", tools: "The person approves", icon: "bank", tone: "green", question: "Is income at least three times the rent?", answer: "Yes.",
    stays: ["Payslips", "Bank statements", "The exact income"], status: "live", demo: "/demo/rent" },
  { team: "Loans", tools: "The person approves", icon: "file", tone: "violet", question: "Does this borrower pre-qualify?", answer: "Permanent job, one existing loan.",
    stays: ["Payslips and work contract", "Facts the person declined", "Everything else in the documents"], status: "live", demo: "/demo/loan" },
  { team: "Insurance", tools: "The person approves", icon: "person", tone: "rose", question: "Which three tariffs fit best?", answer: "Three tariff IDs.",
    stays: ["Diagnoses", "Health notes", "Why each tariff fits"], status: "live", demo: "/demo/insurance" },
  { team: "Booking", tools: "The person approves", icon: "calendar", tone: "amber", question: "When is this student free?", answer: "Three free time slots.",
    stays: ["Other appointments", "Titles and guests", "The rest of the calendar"], status: "live", demo: "/demo/booking" },
];

export function UseCases({ people = false }: { people?: boolean }) {
  return (
    <ul className="uc-grid">
      {(people ? PEOPLE : CASES).map((c) => (
        <li key={c.team} className={`uc tone-${c.tone}`}>
          <div className="uc-head">
            <span className="uc-ico"><Icon name={c.icon} /></span>
            <div><h3>{c.team}</h3><span className="small muted">{c.tools}</span></div>
          </div>
          <p className="uc-q">&ldquo;{c.question}&rdquo;</p>
          <dl className="uc-swap">
            <div className="now"><dt>{people ? "App gets" : "AI tool gets"}</dt><dd><Icon name="check" className="s ok" />{c.answer}</dd></div>
          </dl>
          <div className="stack s">
            <span className="label">Stays inside</span>
            <ul className="marks small muted">
              {c.stays.map((s) => <li key={s}><Icon name="x" className="s bad" />{s}</li>)}
            </ul>
          </div>
          <div className="uc-foot">
            <span className={c.status === "pack" ? "chip" : "chip ok"}>{STATUS[c.status]}</span>
            {c.demo ? <Link href={c.demo} className="uc-go">Try it<Icon name="arrow" className="s" /></Link> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
