import { describe, expect, it } from "vitest";
import { CATEGORIES } from "@/lib/config";
import { addBankCsv, categorise, parseBankCsv, sampleTransactions } from "@/lib/sources/transactions";

const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d);
const rejects = (text: string) => { try { parseBankCsv(text); } catch (e: any) { return e.code as string; } return null; };

describe("bank export parser", () => {
  it("reads a German export: semicolons, comma decimals, dotted dates", () => {
    const csv = ["﻿Kontoauszug Girokonto;;;", "Zeitraum: 01.11.2026 - 30.11.2026;;;", "", "Buchungstag;Wertstellung;Verwendungszweck;Betrag;Währung",
      "01.11.2026;01.11.2026;REWE Markt GmbH Berlin;-54,20;EUR", "03.11.2026;03.11.2026;Gehalt Firma GmbH;2.850,00;EUR", "05.11.26;05.11.26;Miete Wohnung Lindenstr.;-980,00;EUR",
      "07.11.2026;07.11.2026;\"Lieferando; Bestellung 123\";-1.234,56 €;EUR", "9.11.2026;9.11.2026;Unbekannt;+12,5;EUR"].join("\r\n");
    expect(parseBankCsv(csv)).toEqual([
      { d: day(2026, 11, 1), a: -54.2, c: "groceries" }, { d: day(2026, 11, 3), a: 2850, c: "income" }, { d: day(2026, 11, 5), a: -980, c: "housing" },
      { d: day(2026, 11, 7), a: -1234.56, c: "eating_out" }, { d: day(2026, 11, 9), a: 12.5, c: "income" },
    ]);
  });
  it("reads an English export: commas, dot decimals, ISO dates, quoted cells", () => {
    const csv = ["Date,Description,Amount,Balance", "2026-11-01,Starbucks Coffee,-4.50,100.00", '2026-11-02,"Amazon, Marketplace","-1,234.56",50.00', '2026-11-03,"He said ""hi"" at IKEA",-20,30', "2026-11-04T09:30:00Z,Salary ACME,3000.00,3030",
      "2026-11-05,Refund,(12.50),1"].join("\n");
    expect(parseBankCsv(csv)).toEqual([
      { d: day(2026, 11, 1), a: -4.5, c: "eating_out" }, { d: day(2026, 11, 2), a: -1234.56, c: "shopping" }, { d: day(2026, 11, 3), a: -20, c: "shopping" },
      { d: day(2026, 11, 4), a: 3000, c: "income" }, { d: day(2026, 11, 5), a: -12.5, c: "other" },
    ]);
    expect(parseBankCsv("Date\tPayee\tAmount\n01/11/2026\tTesco\t-10.00")).toEqual([{ d: day(2026, 11, 1), a: -10, c: "groceries" }]); // tabs, day first
  });
  it("reads separate debit and credit columns", () => {
    const csv = ["Transaction Date,Details,Debit,Credit", "2026-11-01,Spotify,12.99,", "2026-11-02,Salary,,2500.00", "2026-11-03,Shell fuel,-40.00,", "2026-11-04,Nothing,,", "2026-11-05,Zero,0.00,0.00"].join("\n");
    expect(parseBankCsv(csv)).toEqual([{ d: day(2026, 11, 1), a: -12.99, c: "subscriptions" }, { d: day(2026, 11, 2), a: 2500, c: "income" }, { d: day(2026, 11, 3), a: -40, c: "transport" }]);
    expect(parseBankCsv("Datum;Buchungstext;Soll;Haben\n01.11.2026;Apotheke am Markt;8,95;\n02.11.2026;Erstattung;;20,00")).toEqual([{ d: day(2026, 11, 1), a: -8.95, c: "health" }, { d: day(2026, 11, 2), a: 20, c: "income" }]);
  });
  it("sorts rows into the fixed categories", () => {
    const expected: [string, string][] = [
      ["REWE Sagt Danke", "groceries"], ["LIDL DIENSTLEISTUNG", "groceries"], ["Tesco Stores 1234", "groceries"], ["Restaurant Zur Post", "eating_out"], ["Uber Eats", "eating_out"], ["LIEFERANDO.DE", "eating_out"],
      ["BVG Ticket", "transport"], ["Uber Trip", "transport"], ["DB Vertrieb GmbH", "transport"], ["Miete November", "housing"], ["Rent Flat 3", "housing"], ["Vattenfall Europe", "utilities"], ["Telekom Deutschland", "utilities"],
      ["NETFLIX.COM", "subscriptions"], ["Amazon Prime", "subscriptions"], ["Spotify AB", "subscriptions"], ["Ryanair FR1234", "travel"], ["Booking.com Hotel", "travel"], ["Apotheke", "health"], ["Zahnarzt Dr. Weiss", "health"],
      ["AMAZON EU SARL", "shopping"], ["Zalando SE", "shopping"], ["IKEA Tempelhof", "shopping"], ["Überweisung an Max", "other"], ["", "other"],
    ];
    for (const [text, cat] of expected) expect(categorise(text, -10), text).toBe(cat);
    for (const [text] of expected) expect(categorise(text, 10), text).toBe("income"); // money coming in is income, whatever the text says
    for (const [, cat] of expected) expect([...CATEGORIES, "income"]).toContain(cat);
    for (const t of sampleTransactions(Date.UTC(2026, 10, 10))) expect([...CATEGORIES, "income"]).toContain(t.c);
  });
  it("keeps date, amount and category only: the merchant text is gone", () => {
    const rows = parseBankCsv("Datum;Empfänger;Verwendungszweck;IBAN;Betrag\n01.11.2026;Praxis Dr. Sommer Psychotherapie;Rechnung 4711 SECRETREF;DE89370400440532013000;-120,00\n02.11.2026;REWE;Karte 9999;DE00;-10,00");
    expect(rows).toEqual([{ d: day(2026, 11, 1), a: -120, c: "other" }, { d: day(2026, 11, 2), a: -10, c: "groceries" }]);
    for (const r of rows) expect(Object.keys(r).sort()).toEqual(["a", "c", "d"]);
    expect(JSON.stringify(rows)).not.toMatch(/praxis|sommer|secretref|DE89|4711|9999/i);
  });
  it("skips rows it cannot read and rejects files that are not a bank export", async () => {
    expect(parseBankCsv("Date,Description,Amount\nnot a date,Shop,-5\n2026-11-01,Shop,abc\n2026-11-02,Shop,-5.00\n,,\n2026-11-03,Shop,0")).toEqual([{ d: day(2026, 11, 2), a: -5, c: "shopping" }]);
    for (const garbage of ["", "   \n  ", "hello world", "just,some,words\n1,2,3", "Date,Description\n2026-11-01,Shop", "Amount,Description\n-5,Shop", "Date,Description,Amount", "Date,Description,Amount\nfoo,bar,baz",
      "BEGIN:VCALENDAR\nDTSTART:20270115T100000Z\nEND:VCALENDAR", "{\"date\":\"2026-11-01\",\"amount\":5}", "\u0000\u0001\u0002PNG\u0000date amount", "<html><body>date amount</body></html>"])
      expect(rejects(garbage), JSON.stringify(garbage)).toBe("not_a_bank_export");
    await expect(addBankCsv("sub_x", "x.csv", "hello")).rejects.toMatchObject({ code: "not_a_bank_export", status: 400 });
    await expect(addBankCsv("sub_x", "x.csv", `Date,Amount\n${"2026-11-01,-1\n".repeat(300_000)}`)).rejects.toMatchObject({ code: "too_large", status: 400 });
  });
});
