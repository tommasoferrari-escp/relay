import type { IconName } from "./Icon";

export type Scene = {
  tab: string;
  source: string;
  sourceIcon: IconName;
  rows: [string, string][];
  app: string;
  question: string;
  answer: string;
  /** The answer in a few words, for the band where several cases sit side by side. */
  short: string;
};

/**
 * Everyday cases, a company's tools and its AI agents first, then a person's own data.
 * The data on the left is made-up sample data; the answers have the exact shape each contract allows.
 */
export const SCENES: Scene[] = [
  {
    tab: "A shop's orders",
    source: "Northwind's order record",
    sourceIcon: "database",
    rows: [["Order", "NW-1001, delivered"], ["Name", "Marta Keller"], ["Email", "marta.keller@example.com"], ["Note", "Gift, please do not call"]],
    app: "An AI support agent",
    question: "Can order NW-1001 be refunded?",
    answer: "Yes. It was delivered in the last 30 days.",
    short: "Yes, refundable",
  },
  {
    tab: "A CRM",
    source: "Northwind's CRM record",
    sourceIcon: "person",
    rows: [["Account", "Bergmann GmbH"], ["Contact", "jonas.bergmann@example.com"], ["Spend", "€1,240 a month"], ["Note", "Complained twice in May"]],
    app: "An AI sales agent",
    question: "Is this account at risk of leaving?",
    answer: "Yes. Marked as high risk.",
    short: "Yes, at risk",
  },
  {
    tab: "An HR tool",
    source: "Northwind's personnel file",
    sourceIcon: "file",
    rows: [["Employee", "Sam Okafor"], ["Salary", "€3,400 a month"], ["Sick days", "9 this year"], ["Leave left", "12 days"]],
    app: "An AI HR assistant",
    question: "Does Sam have five days of leave left?",
    answer: "Yes.",
    short: "Yes, enough leave",
  },
  {
    tab: "A bank account",
    source: "Lea's bank history",
    sourceIcon: "bank",
    rows: [["1 Nov", "Salary, €2,850.00"], ["3 Nov", "Pharmacy, €18.90"], ["5 Nov", "Dating app, €29.99"], ["6 Nov", "Rent, €950.00"]],
    app: "A rental site",
    question: "Does Lea's income cover three times the rent?",
    answer: "Income between €2,700 and €3,000",
    short: "Income €2,700 to €3,000",
  },
  {
    tab: "A calendar",
    source: "Lea's calendar",
    sourceIcon: "calendar",
    rows: [["Mon 10:00", "Physio appointment"], ["Tue 13:00", "Lunch with Sam, Café Lindt"], ["Wed 18:00", "Therapy session"], ["Thu 11:00", "Job interview at Acme"]],
    app: "A tutoring site",
    question: "When could Lea take a one-hour lesson next week?",
    answer: "Tuesday 15:00 or Thursday 09:00",
    short: "Tue 15:00 or Thu 09:00",
  },
  {
    tab: "Health records",
    source: "Lea's health summary",
    sourceIcon: "file",
    rows: [["Eyes", "Wears glasses"], ["Dental", "Two fillings last year"], ["Knee", "Physio after a football injury"], ["Hospital", "No stays"]],
    app: "An insurance comparison site",
    question: "Which of our tariffs fit Lea best?",
    answer: "Its own top three. No diagnoses.",
    short: "Top three tariffs",
  },
  {
    tab: "Payslips",
    source: "Lea's payslip and contract",
    sourceIcon: "file",
    rows: [["Employer", "Acme GmbH, permanent"], ["Net pay", "€2,740 a month"], ["Loans", "One car loan"], ["Home", "Berlin"]],
    app: "A loan broker",
    question: "Does Lea pre-qualify for this loan?",
    answer: "Only the facts Lea ticked.",
    short: "The facts Lea ticked",
  },
];
