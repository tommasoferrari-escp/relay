"use client";

import { useState } from "react";
import Link from "next/link";
import { Icon, type IconName } from "../components/Icon";

type Case = {
  title: string; examples: string; icon: IconName; tone: string; who: "people" | "company";
  question: string; answer: string; cadence: string; ongoing: boolean; today: boolean; needs?: string; demo?: string;
};

/** Proposed uses. The named companies are illustrations of where the pattern fits: none is a customer or partner. */
const CASES: Case[] = [
  { title: "Renting a flat", examples: "ImmoScout24, Airbnb, HousingAnywhere", icon: "bank", tone: "green", who: "people", question: "Is income at least three times the rent?", answer: "An income range, never a payslip", cadence: "At application, then at each renewal", ongoing: true, today: true, demo: "/demo/coach" },
  { title: "Scheduling and booking", examples: "Calendly, Doctolib, Treatwell", icon: "calendar", tone: "amber", who: "people", question: "When is this person free this week?", answer: "Up to three free times", cadence: "Every week, and at every reschedule", ongoing: true, today: true, demo: "/demo/booking" },
  { title: "Buy now, pay later and credit limits", examples: "Klarna, N26, Revolut", icon: "bank", tone: "green", who: "people", question: "Roughly how much is left after fixed costs each month?", answer: "A range per month", cadence: "Every month, while the credit line is open", ongoing: true, today: true, demo: "/demo/coach" },
  { title: "Budgeting and money coaching", examples: "Finanzguru, YNAB, Monzo", icon: "bank", tone: "green", who: "people", question: "How did spending on groceries change this month?", answer: "Five ranges, no purchases", cadence: "Every month", ongoing: true, today: true, demo: "/demo/coach" },
  { title: "Personalised offers", examples: "Zalando, Booking.com, GetYourGuide", icon: "file", tone: "violet", who: "people", question: "Which of our ten offers suit this person best?", answer: "The top three, no reasons", cadence: "Every week, as offers change", ongoing: true, today: true, demo: "/demo/trips" },
  { title: "AI assistants that know you", examples: "ChatGPT, Claude, Perplexity, Alexa", icon: "person", tone: "rose", who: "people", question: "What should I know before planning this trip?", answer: "Only the facts the person ticked", cadence: "Refreshed whenever the person changes them", ongoing: true, today: true, demo: "/demo/assistant" },
  { title: "Student and age discounts", examples: "Spotify, Deutsche Bahn, UNiDAYS", icon: "person", tone: "rose", who: "people", question: "Is this person a student right now?", answer: "Yes or no", cadence: "Every semester", ongoing: true, today: false, needs: "A source for enrolment records" },
  { title: "Fitness rewards and insurance", examples: "Urban Sports Club, Strava, Generali Vitality", icon: "check", tone: "amber", who: "people", question: "Was this person active three times this week?", answer: "Yes or no", cadence: "Every week", ongoing: true, today: false, needs: "A source for activity data" },
  { title: "Energy tariffs", examples: "Octopus Energy, tado°, Ostrom", icon: "refresh", tone: "blue", who: "people", question: "Roughly how much power was used this month?", answer: "A range", cadence: "Every month", ongoing: true, today: false, needs: "A source for meter readings" },
  { title: "Hiring checks", examples: "LinkedIn, Personio, Greenhouse", icon: "file", tone: "violet", who: "people", question: "Does this person have three years of experience in this field?", answer: "Yes or no", cadence: "Once per application", ongoing: false, today: false, needs: "Yes/no checks on a person's documents" },
  { title: "AI support agents", examples: "Zendesk, Intercom, Shopify shops", icon: "database", tone: "blue", who: "company", question: "Can this order be refunded?", answer: "Yes or no, with a reason", cadence: "On every ticket, all day", ongoing: true, today: true, demo: "/demo/support" },
  { title: "AI sales and success agents", examples: "Salesforce, HubSpot, Pipedrive", icon: "database", tone: "blue", who: "company", question: "Is this account at risk of leaving?", answer: "Yes or no, with a reason", cadence: "Every day, for every account", ongoing: true, today: true, demo: "/demo/support" },
  { title: "HR assistants", examples: "Personio, Workday, HiBob", icon: "person", tone: "rose", who: "company", question: "Is this employee eligible for parental leave?", answer: "Yes or no, never the file", cadence: "On every request", ongoing: true, today: true, demo: "/demo/support" },
  { title: "Partners and vendors", examples: "Shopify apps, marketplaces, agencies", icon: "key", tone: "violet", who: "company", question: "How many customers are in Germany?", answer: "A range, hidden when the group is small", cadence: "Every week", ongoing: true, today: true, demo: "/demo/support" },
  { title: "Bank and insurer chat assistants", examples: "bunq, ING, Allianz", icon: "bank", tone: "green", who: "company", question: "Is this customer eligible for the premium account?", answer: "Yes or no, with a reason", cadence: "On every conversation", ongoing: true, today: true, demo: "/demo/support" },
];

const FILTERS: [string, string, (c: Case) => boolean][] = [
  ["all", "All", () => true],
  ["ongoing", "Asked more than once", (c) => c.ongoing],
  ["people", "A person approves", (c) => c.who === "people"],
  ["company", "A company decides", (c) => c.who === "company"],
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
              <div><h3>{c.title}</h3><span className="small muted">Could fit: {c.examples}</span></div>
            </div>
            <p className="uc-q"><span className="label">The question</span>&ldquo;{c.question}&rdquo;</p>
            <p className="uc-a"><span className="label">The answer</span>{c.answer}</p>
            <div className="uc-foot">
              <span className="chip uc-cad"><Icon name="refresh" className="s" />{c.cadence}</span>
              {c.today ? <span className="chip ok">Works today</span> : <span className="chip" title={c.needs}>Needs: {c.needs}</span>}
              {c.demo ? <Link href={c.demo} className="uc-go">Closest demo<Icon name="arrow" className="s" /></Link> : null}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
