"use client";

import { useState } from "react";
import Link from "next/link";
import { Icon, type IconName } from "../components/Icon";

type Case = {
  title: string; examples: string; icon: IconName; tone: string; who: "people" | "company";
  question: string; before: string; after: string; today: boolean; needs?: string; demo?: string;
};

/**
 * Proposed uses, a company's agents first. Each passes the two-sided test in DESIGN.md: the data is sensitive, less of it
 * is handed over than today, and the business needs the answer. The named companies show where the pattern fits: none is a customer or partner.
 */
const CASES: Case[] = [
  { title: "AI support agents", examples: "Zendesk, Intercom, Shopify shops", icon: "database", tone: "blue", who: "company", question: "Can this order be refunded?", before: "The agent reads the customer record", after: "Yes or no, with a reason", today: true, demo: "/demo/support" },
  { title: "AI sales agents", examples: "Salesforce, HubSpot, Pipedrive", icon: "database", tone: "blue", who: "company", question: "Is this account at risk of leaving?", before: "An AI vendor gets the whole CRM", after: "Yes or no, with a reason", today: true, demo: "/demo/support" },
  { title: "HR assistants", examples: "Personio, Workday, HiBob", icon: "person", tone: "rose", who: "company", question: "Is this employee eligible for leave?", before: "The assistant reads the personnel file", after: "Yes or no", today: true, demo: "/demo/support" },
  { title: "AI finance agents", examples: "Lexware Office, sevDesk, Moneybird", icon: "bank", tone: "green", who: "company", question: "Is this invoice paid?", before: "The agent reads the whole ledger", after: "Yes or no, with a reason", today: true, demo: "/demo/support" },
  { title: "AI order and shipping agents", examples: "Shopify, Sendcloud, ShipStation", icon: "database", tone: "amber", who: "company", question: "Has this order shipped?", before: "The agent reads the full order", after: "Yes or no, with a reason", today: true, demo: "/demo/support" },
  { title: "Employment confirmation", examples: "Personio, DATEV, SAP SuccessFactors", icon: "file", tone: "violet", who: "company", question: "Does this person work here full time?", before: "A letter with salary details", after: "Yes or no", today: true, demo: "/demo/support" },
  { title: "Agencies and partners", examples: "Shopify apps, marketplaces, agencies", icon: "key", tone: "violet", who: "company", question: "How many customers are in Germany?", before: "An export of the customer list", after: "A range", today: true, demo: "/demo/support" },
  { title: "Bank and insurer assistants", examples: "bunq, ING, Allianz", icon: "bank", tone: "green", who: "company", question: "Eligible for the premium account?", before: "The assistant sees the full account", after: "Yes or no, with a reason", today: true, demo: "/demo/support" },
  { title: "Renting a flat", examples: "ImmoScout24, HousingAnywhere, Spotahome", icon: "bank", tone: "green", who: "people", question: "Does income cover three times the rent?", before: "Payslips and bank statements", after: "An income range", today: true, demo: "/demo/rent" },
  { title: "Loans and mortgages", examples: "Check24, Smava, Interhyp", icon: "file", tone: "rose", who: "people", question: "Does this borrower pre-qualify?", before: "Payslips, contract and statements by email", after: "A few facts the person ticks", today: true, demo: "/demo/loan" },
  { title: "Buy now, pay later", examples: "Klarna, Scalapay, PayPal", icon: "bank", tone: "green", who: "people", question: "Can this person afford the instalments?", before: "Access to the whole account history", after: "A spending range", today: true, demo: "/demo/rent" },
  { title: "Insurance comparison", examples: "Check24, Verivox, Clark", icon: "file", tone: "violet", who: "people", question: "Which of our tariffs fit this person?", before: "A health questionnaire", after: "The top three tariffs", today: true, demo: "/demo/insurance" },
  { title: "Reduced tariffs", examples: "Telekom, BVG, Vattenfall", icon: "bank", tone: "green", who: "people", question: "Is income below the threshold?", before: "The full tax notice", after: "An income range", today: true, demo: "/demo/rent" },
  { title: "Scheduling", examples: "Calendly, Doctolib, Treatwell", icon: "calendar", tone: "amber", who: "people", question: "When is this person free?", before: "Access to the whole calendar", after: "Three free times", today: true, demo: "/demo/booking" },
  { title: "Age checks", examples: "Flink, Uber Eats, Tipico", icon: "person", tone: "rose", who: "people", question: "Is this person over 18?", before: "A photo of their ID", after: "Yes or no", today: false, needs: "a verified ID source" },
  { title: "Student discounts", examples: "Spotify, Deutsche Bahn, UNiDAYS", icon: "person", tone: "rose", who: "people", question: "Is this person a student right now?", before: "A copy of the student ID", after: "Yes or no", today: false, needs: "enrolment records" },
  { title: "Car rental and sharing", examples: "Sixt, Miles, Getaround", icon: "key", tone: "amber", who: "people", question: "Licence held for three years?", before: "Scans of the driving licence", after: "Yes or no", today: false, needs: "licence records" },
  { title: "Fitness rewards", examples: "Generali Vitality, Urban Sports Club, AOK", icon: "check", tone: "amber", who: "people", question: "Active three times this week?", before: "All activity and health data", after: "Yes or no", today: false, needs: "activity data" },
];

const FILTERS: [string, string, (c: Case) => boolean][] = [
  ["all", "All", () => true],
  ["company", "A company decides", (c) => c.who === "company"],
  ["people", "A person approves", (c) => c.who === "people"],
  ["today", "Works today", (c) => c.today],
];

export function UseCases() {
  const [f, setF] = useState("all");
  const test = FILTERS.find(([k]) => k === f)![2];
  const shown = CASES.filter(test);
  return (
    <>
      <div className="uc-filters" role="group" aria-label="Filter use cases">
        {FILTERS.map(([k, label, t]) => (
          <button key={k} type="button" aria-pressed={f === k} onClick={() => setF(k)}>{label}<span>{CASES.filter(t).length}</span></button>
        ))}
      </div>
      <ul className="uc-grid">
        {shown.map((c) => (
          <li key={c.title} className={`uc tone-${c.tone}`}>
            <div className="uc-head">
              <span className="uc-ico"><Icon name={c.icon} /></span>
              <div><h3>{c.title}</h3><span className="small muted">{c.examples}</span></div>
            </div>
            <p className="uc-q">&ldquo;{c.question}&rdquo;</p>
            <dl className="uc-swap">
              <div className="was"><dt>Today</dt><dd><Icon name="x" className="s bad" />{c.before}</dd></div>
              <div className="now"><dt>With Relay</dt><dd><Icon name="check" className="s ok" />{c.after}</dd></div>
            </dl>
            <div className="uc-foot">
              {c.today ? <span className="chip ok">Works today</span> : <span className="chip">Needs {c.needs}</span>}
              {c.demo ? <Link href={c.demo} className="uc-go">Closest demo<Icon name="arrow" className="s" /></Link> : null}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
