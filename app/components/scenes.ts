import type { IconName } from "./Icon";

export type Scene = {
  tab: string;
  source: string;
  sourceIcon: IconName;
  rows: [string, string][];
  app: string;
  question: string;
  answer: string;
};

/** Everyday cases. The data on the left is sample data from the live demos; the answers have the exact shape each contract allows. */
export const SCENES: Scene[] = [
  {
    tab: "A calendar",
    source: "Lea's calendar",
    sourceIcon: "calendar",
    rows: [["Mon 10:00", "Physio appointment"], ["Tue 13:00", "Lunch with Sam, Café Lindt"], ["Wed 18:00", "Therapy session"], ["Thu 11:00", "Job interview at Acme"]],
    app: "A tutoring site",
    question: "When could Lea take a one-hour lesson next week?",
    answer: "Tuesday 15:00 or Thursday 09:00",
  },
  {
    tab: "A bank account",
    source: "Lea's bank history",
    sourceIcon: "bank",
    rows: [["1 Nov", "Salary, €2,850.00"], ["3 Nov", "Pharmacy, €18.90"], ["5 Nov", "Dating app, €29.99"], ["6 Nov", "Rent, €950.00"]],
    app: "A rental site",
    question: "Does Lea's income cover three times the rent?",
    answer: "Income between €2,700 and €3,000",
  },
  {
    tab: "A customer record",
    source: "Northwind's customer record",
    sourceIcon: "database",
    rows: [["Order", "NW-1001, delivered"], ["Name", "Marta Keller"], ["Email", "marta.keller@example.com"], ["Note", "Gift, please do not call"]],
    app: "An AI support agent",
    question: "Can order NW-1001 be refunded?",
    answer: "Yes. It was delivered in the last 30 days.",
  },
  {
    tab: "Health records",
    source: "Lea's health summary",
    sourceIcon: "file",
    rows: [["Eyes", "Wears glasses"], ["Dental", "Two fillings last year"], ["Knee", "Physio after a football injury"], ["Hospital", "No stays"]],
    app: "An insurance comparison site",
    question: "Which of our tariffs fit Lea best?",
    answer: "Its own top three. No diagnoses.",
  },
  {
    tab: "Payslips",
    source: "Lea's payslip and contract",
    sourceIcon: "file",
    rows: [["Employer", "Acme GmbH, permanent"], ["Net pay", "€2,740 a month"], ["Loans", "One car loan"], ["Home", "Berlin"]],
    app: "A loan broker",
    question: "Does Lea pre-qualify for this loan?",
    answer: "Only the facts Lea ticked.",
  },
];
