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
    rows: [["2 Nov", "Supermarket, €42.10"], ["3 Nov", "Pharmacy, €18.90"], ["5 Nov", "Dating app, €29.99"], ["6 Nov", "Rent, €950.00"]],
    app: "A budgeting coach",
    question: "Roughly how much does Lea spend on groceries a month?",
    answer: "Between €250 and €350",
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
    tab: "Personal notes",
    source: "Lea's notes",
    sourceIcon: "file",
    rows: [["Diary", "Loved the kayak weekend"], ["Health", "Knee still hurts on stairs"], ["Money", "Keep trips under €400"], ["Friends", "Sam hates crowded beaches"]],
    app: "A travel site",
    question: "Which of our eight weekend trips would Lea enjoy most?",
    answer: "Its own top three, in order. No reasons.",
  },
  {
    tab: "A profile",
    source: "Lea's documents",
    sourceIcon: "file",
    rows: [["Passport", "Number and date of birth"], ["Doctor", "Allergy letter"], ["Diet", "Vegetarian"], ["Home", "Berlin, near BER airport"]],
    app: "An AI travel assistant",
    question: "What should I know before planning Lea's trip?",
    answer: "Vegetarian. Flies from Berlin. Only what Lea ticked.",
  },
];
