import { describe, expect, it } from "vitest";
import { addIcsUpload } from "@/lib/sources/calendar";
import { type MinEvent, busyIntervals, mergeIntervals, parseIcs } from "@/lib/sources/ics";

const TZ = "Europe/Berlin";
const cal = (...lines: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", ...lines, "END:VCALENDAR"].join("\r\n");
const ev = (...lines: string[]) => ["BEGIN:VEVENT", "UID:x", "SUMMARY:Secret title", ...lines, "END:VEVENT"];
const utc = (y: number, m: number, d: number, h = 0, mi = 0) => Date.UTC(y, m - 1, d, h, mi);
const YEAR: [number, number] = [utc(2027, 1, 1), utc(2028, 1, 1)];
/** Start times of every busy block in 2027, as ISO strings. */
const starts = (events: MinEvent[], window = YEAR) => busyIntervals(events, window[0], window[1]).map(([s]) => new Date(s).toISOString().slice(0, 16));
const one = (...lines: string[]) => parseIcs(cal(...ev(...lines)), TZ);

describe("calendar parser: single entries", () => {
  it("reads UTC times", () => {
    const e = one("DTSTART:20270115T100000Z", "DTEND:20270115T113000Z");
    expect(e).toEqual([{ w: [2027, 1, 15, 10, 0], tz: "UTC", dur: 90 }]);
    expect(busyIntervals(e, ...YEAR)).toEqual([[utc(2027, 1, 15, 10), utc(2027, 1, 15, 11, 30)]]);
  });
  it("reads times with a TZID", () => {
    const e = one("DTSTART;TZID=America/New_York:20270115T090000", "DTEND;TZID=America/New_York:20270115T100000");
    expect(e).toEqual([{ w: [2027, 1, 15, 9, 0], tz: "America/New_York", dur: 60 }]);
    expect(starts(e)).toEqual(["2027-01-15T14:00"]);
    // start and end in different zones still give the real length
    expect(one("DTSTART;TZID=Europe/Berlin:20270115T090000", "DTEND;TZID=Europe/London:20270115T090000")[0].dur).toBe(60);
    expect(one('DTSTART;TZID="Europe/Berlin":20270115T090000', "DURATION:PT1H")[0].tz).toBe("Europe/Berlin");
  });
  it("reads floating times in the calendar's zone, or the person's when the calendar names none", () => {
    expect(starts(one("DTSTART:20270115T090000", "DTEND:20270115T100000"))).toEqual(["2027-01-15T08:00"]);
    const tokyo = parseIcs(cal("X-WR-TIMEZONE:Asia/Tokyo", ...ev("DTSTART:20270115T090000", "DTEND:20270115T100000")), TZ);
    expect(tokyo[0].tz).toBe("Asia/Tokyo");
    expect(starts(tokyo)).toEqual(["2027-01-15T00:00"]);
    // a zone name that is not a real zone falls back instead of being stored
    const odd = one("DTSTART;TZID=Mars/Olympus Mons:20270115T090000", "DTEND;TZID=Mars/Olympus Mons:20270115T100000");
    expect(odd).toEqual([{ w: [2027, 1, 15, 9, 0], tz: TZ, dur: 60 }]);
    expect(parseIcs(cal("X-WR-TIMEZONE:Not/AZone", ...ev("DTSTART:20270115T090000")), TZ)[0].tz).toBe(TZ);
  });
  it("reads DURATION, and assumes 30 minutes when there is no end", () => {
    expect(one("DTSTART:20270115T100000Z", "DURATION:PT45M")[0].dur).toBe(45);
    expect(one("DTSTART:20270115T100000Z", "DURATION:P1DT2H")[0].dur).toBe(26 * 60);
    expect(one("DTSTART:20270115T100000Z", "DURATION:P1W")[0].dur).toBe(7 * 1440);
    expect(one("DTSTART:20270115T100000Z")[0].dur).toBe(30);
    expect(one("DTSTART:20270115T100000Z", "DTEND:20270115T090000Z")[0].dur).toBe(30); // an end before the start is not trusted
    expect(one("DTSTART:20270115T100000Z", "DURATION:garbage")[0].dur).toBe(30);
    expect(one("DTSTART:20270101T000000Z", "DTEND:20280101T000000Z")[0].dur).toBe(31 * 1440); // capped
  });
  it("ignores all-day entries unless they are marked busy", () => {
    expect(one("DTSTART;VALUE=DATE:20270115", "DTEND;VALUE=DATE:20270116")).toEqual([]);
    expect(one("DTSTART;VALUE=DATE:20270115", "DTEND;VALUE=DATE:20270116", "TRANSP:TRANSPARENT")).toEqual([]);
    const busy = one("DTSTART;VALUE=DATE:20270115", "DTEND;VALUE=DATE:20270117", "TRANSP:OPAQUE");
    expect(busy).toEqual([{ w: [2027, 1, 15, 0, 0], tz: TZ, dur: 2880, allDay: true }]);
    expect(busyIntervals(busy, ...YEAR)).toEqual([[utc(2027, 1, 14, 23), utc(2027, 1, 16, 23)]]); // midnight to midnight, Berlin time
    expect(one("DTSTART;VALUE=DATE:20270115", "TRANSP:OPAQUE")[0].dur).toBe(1440);
  });
  it("ignores cancelled and transparent entries", () => {
    expect(one("DTSTART:20270115T100000Z", "DTEND:20270115T110000Z", "STATUS:CANCELLED")).toEqual([]);
    expect(one("DTSTART:20270115T100000Z", "DTEND:20270115T110000Z", "Status:Cancelled ")).toEqual([]);
    expect(one("DTSTART:20270115T100000Z", "DTEND:20270115T110000Z", "TRANSP:TRANSPARENT")).toEqual([]);
    expect(one("DTSTART:20270115T100000Z", "DTEND:20270115T110000Z", "transp:transparent")).toEqual([]);
    expect(one("DTSTART:20270115T100000Z", "DTEND:20270115T110000Z", "STATUS:TENTATIVE", "TRANSP:OPAQUE")).toHaveLength(1);
    expect(one("DTSTART:20270115T100000Z", "DTEND:20270115T110000Z", "STATUS:CONFIRMED")).toHaveLength(1);
  });
});

describe("calendar parser: repeating entries", () => {
  const at9 = (day: string, ...rest: string[]) => one(`DTSTART;TZID=Europe/Berlin:${day}T090000`, `DTEND;TZID=Europe/Berlin:${day}T100000`, ...rest);
  it("DAILY with COUNT, INTERVAL and UNTIL", () => {
    expect(starts(at9("20270111", "RRULE:FREQ=DAILY;COUNT=3"))).toEqual(["2027-01-11T08:00", "2027-01-12T08:00", "2027-01-13T08:00"]);
    expect(starts(at9("20270111", "RRULE:FREQ=DAILY;INTERVAL=2;COUNT=3"))).toEqual(["2027-01-11T08:00", "2027-01-13T08:00", "2027-01-15T08:00"]);
    expect(starts(at9("20270111", "RRULE:FREQ=DAILY;UNTIL=20270113T080000Z"))).toEqual(["2027-01-11T08:00", "2027-01-12T08:00", "2027-01-13T08:00"]); // UNTIL is inclusive
    expect(starts(at9("20270111", "RRULE:FREQ=DAILY;UNTIL=20270113T075959Z"))).toEqual(["2027-01-11T08:00", "2027-01-12T08:00"]);
    expect(starts(at9("20270111", "RRULE:FREQ=DAILY;UNTIL=20270113"))).toEqual(["2027-01-11T08:00", "2027-01-12T08:00", "2027-01-13T08:00"]);
    expect(starts(at9("20270111", "RRULE:FREQ=DAILY;COUNT=1"))).toEqual(["2027-01-11T08:00"]);
    expect(starts(at9("20270111", "RRULE:FREQ=DAILY;INTERVAL=0;COUNT=2"))).toHaveLength(2); // a zero interval must not loop forever
  });
  it("WEEKLY with BYDAY, INTERVAL, COUNT and UNTIL", () => {
    // 11 January 2027 is a Monday
    expect(starts(at9("20270111", "RRULE:FREQ=WEEKLY;COUNT=3"))).toEqual(["2027-01-11T08:00", "2027-01-18T08:00", "2027-01-25T08:00"]);
    expect(starts(at9("20270111", "RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=5"))).toEqual(["2027-01-11T08:00", "2027-01-13T08:00", "2027-01-15T08:00", "2027-01-18T08:00", "2027-01-20T08:00"]);
    expect(starts(at9("20270111", "RRULE:FREQ=WEEKLY;BYDAY=FR,MO;COUNT=3"))).toEqual(["2027-01-11T08:00", "2027-01-15T08:00", "2027-01-18T08:00"]); // order in the rule does not matter
    expect(starts(at9("20270111", "RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO;COUNT=3"))).toEqual(["2027-01-11T08:00", "2027-01-25T08:00", "2027-02-08T08:00"]);
    expect(starts(at9("20270111", "RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=3"))).toEqual(["2027-01-11T08:00", "2027-01-25T08:00", "2027-02-08T08:00"]);
    expect(starts(at9("20270111", "RRULE:FREQ=WEEKLY;UNTIL=20270201T000000Z"))).toEqual(["2027-01-11T08:00", "2027-01-18T08:00", "2027-01-25T08:00"]);
    expect(starts(at9("20270111", "RRULE:FREQ=WEEKLY;BYDAY=MO,TH;UNTIL=20270121T235959Z"))).toEqual(["2027-01-11T08:00", "2027-01-14T08:00", "2027-01-18T08:00", "2027-01-21T08:00"]);
    expect(starts(at9("20270111", "RRULE:FREQ=WEEKLY;WKST=MO;BYDAY=MO"), [utc(2027, 1, 1), utc(2027, 2, 1)])).toEqual(["2027-01-11T08:00", "2027-01-18T08:00", "2027-01-25T08:00"]);
  });
  it("WEEKLY every second week on two days, when the series starts on the later day", () => {
    // 6 January 2027 is a Wednesday. Weeks run Monday to Sunday, so the next occurrences are Mon 18 and Wed 20, not Mon 11.
    expect(starts(at9("20270106", "RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;COUNT=5"))).toEqual(["2027-01-06T08:00", "2027-01-18T08:00", "2027-01-20T08:00", "2027-02-01T08:00", "2027-02-03T08:00"]);
  });
  it("finds occurrences far from the first one without walking the whole series", () => {
    const weekly = at9("20200107", "RRULE:FREQ=WEEKLY;BYDAY=TU"); // Tuesdays since January 2020
    expect(starts(weekly, [utc(2027, 3, 1), utc(2027, 3, 8)])).toEqual(["2027-03-02T08:00"]);
    expect(starts(at9("20200107", "RRULE:FREQ=DAILY"), [utc(2027, 3, 1, 12), utc(2027, 3, 3)])).toEqual(["2027-03-02T08:00"]);
    expect(starts(at9("20200107", "RRULE:FREQ=WEEKLY;BYDAY=TU;UNTIL=20261231T000000Z"), [utc(2027, 3, 1), utc(2027, 3, 8)])).toEqual([]);
    expect(starts(at9("20270301", "RRULE:FREQ=DAILY"), [utc(2027, 1, 1), utc(2027, 2, 1)])).toEqual([]); // nothing before the series starts
  });
  it("EXDATE removes single occurrences", () => {
    const all = ["2027-01-11T08:00", "2027-01-18T08:00", "2027-01-25T08:00", "2027-02-01T08:00"];
    expect(starts(at9("20270111", "RRULE:FREQ=WEEKLY;COUNT=4"))).toEqual(all);
    expect(starts(at9("20270111", "RRULE:FREQ=WEEKLY;COUNT=4", "EXDATE;TZID=Europe/Berlin:20270118T090000"))).toEqual([all[0], all[2], all[3]]);
    expect(starts(at9("20270111", "RRULE:FREQ=WEEKLY;COUNT=4", "EXDATE:20270125T080000Z"))).toEqual([all[0], all[1], all[3]]);
    expect(starts(at9("20270111", "RRULE:FREQ=WEEKLY;COUNT=4", "EXDATE;TZID=Europe/Berlin:20270118T090000,20270201T090000"))).toEqual([all[0], all[2]]);
    expect(starts(at9("20270111", "RRULE:FREQ=WEEKLY;COUNT=4", "EXDATE;TZID=Europe/Berlin:20270118T090000", "EXDATE;TZID=Europe/Berlin:20270125T090000"))).toEqual([all[0], all[3]]);
    expect(starts(at9("20270111", "RRULE:FREQ=WEEKLY;COUNT=4", "EXDATE:20270118T090000"))).toEqual([all[0], all[2], all[3]]); // floating: same zone as the entry
    expect(starts(at9("20270111", "RRULE:FREQ=WEEKLY;COUNT=4", "EXDATE;TZID=Europe/Berlin:20270119T090000"))).toEqual(all); // a date that is not an occurrence changes nothing
  });
  it("keeps the local time when daylight saving changes inside a weekly series", () => {
    // Berlin switches to summer time on Sunday 28 March 2027 and back on Sunday 31 October 2027
    expect(starts(at9("20270315", "RRULE:FREQ=WEEKLY;COUNT=4"))).toEqual(["2027-03-15T08:00", "2027-03-22T08:00", "2027-03-29T07:00", "2027-04-05T07:00"]);
    expect(starts(at9("20271018", "RRULE:FREQ=WEEKLY;COUNT=4"))).toEqual(["2027-10-18T07:00", "2027-10-25T07:00", "2027-11-01T08:00", "2027-11-08T08:00"]);
    expect(starts(at9("20270326", "RRULE:FREQ=DAILY;COUNT=4"))).toEqual(["2027-03-26T08:00", "2027-03-27T08:00", "2027-03-28T07:00", "2027-03-29T07:00"]);
    // a series written in UTC does not move with Berlin's clock
    expect(starts(one("DTSTART:20270315T080000Z", "DTEND:20270315T090000Z", "RRULE:FREQ=WEEKLY;COUNT=3"))).toEqual(["2027-03-15T08:00", "2027-03-22T08:00", "2027-03-29T08:00"]);
    // the length stays one hour on both sides of the change
    for (const [s, e] of busyIntervals(at9("20270315", "RRULE:FREQ=WEEKLY;COUNT=4"), ...YEAR)) expect(e - s).toBe(3_600_000);
  });
  it("MONTHLY and YEARLY skip dates that do not exist", () => {
    expect(starts(at9("20270131", "RRULE:FREQ=MONTHLY;COUNT=3"))).toEqual(["2027-01-31T08:00", "2027-03-31T07:00", "2027-05-31T07:00"]);
    expect(starts(at9("20270115", "RRULE:FREQ=MONTHLY;INTERVAL=3;COUNT=3"))).toEqual(["2027-01-15T08:00", "2027-04-15T07:00", "2027-07-15T07:00"]);
    expect(starts(at9("20240229", "RRULE:FREQ=YEARLY"), [utc(2025, 1, 1), utc(2029, 1, 1)])).toEqual(["2028-02-29T08:00"]);
  });
});

describe("calendar parser: file format", () => {
  it("joins folded lines before reading them", () => {
    const text = cal("BEGIN:VEVENT", "SUMMARY:Lunch with someone", " DTSTART:20200101T000000Z", "DTSTART;TZID=Europe/Ber", " lin:20270115T09", "\t0000", "DTEND;TZID=Europe/Berlin:2027", " 0115T100000", "RRULE:FREQ=WEEKLY;COU", " NT=2", "END:VEVENT");
    const e = parseIcs(text, TZ);
    expect(e).toEqual([{ w: [2027, 1, 15, 9, 0], tz: TZ, dur: 60, rr: { freq: "WEEKLY", interval: 1, count: 2 } }]);
    expect(parseIcs(text.replace(/\r\n/g, "\n"), TZ)).toEqual(e); // bare line feeds work too
  });
  it("ignores VALARM blocks, including their own DURATION and TRIGGER", () => {
    const e = one("DTSTART:20270115T100000Z", "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT15M", "DURATION:PT5M", "REPEAT:2", "DTSTART:20200101T000000Z", "STATUS:CANCELLED", "TRANSP:TRANSPARENT", "END:VALARM",
      "BEGIN:VALARM", "ACTION:AUDIO", "TRIGGER;VALUE=DATE-TIME:20270115T093000Z", "END:VALARM", "DURATION:PT2H");
    expect(e).toEqual([{ w: [2027, 1, 15, 10, 0], tz: "UTC", dur: 120 }]);
  });
  it("keeps timing only: nothing else from the file is in the result", () => {
    const text = cal("X-WR-CALNAME:Private calendar of J. Doe", ...ev("LOCATION:Clinic, room 4", "DESCRIPTION:Bring the test results", "ATTENDEE;CN=Dr. Who:mailto:who@example.com", "ORGANIZER:mailto:boss@example.com",
      "CATEGORIES:medical", "X-CUSTOM:leak", "DTSTART;TZID=Europe/Berlin;X-NOTE=leak:20270115T090000", "DTEND;TZID=Europe/Berlin:20270115T100000", "RRULE:FREQ=WEEKLY;BYDAY=MO,XX;X-LEAK=leak;COUNT=2", "EXDATE:leak,20270118T080000Z"));
    const e = parseIcs(text, TZ);
    expect(e).toEqual([{ w: [2027, 1, 15, 9, 0], tz: TZ, dur: 60, rr: { freq: "WEEKLY", interval: 1, count: 2, byday: [1] }, ex: [utc(2027, 1, 18, 8)] }]);
    expect(JSON.stringify(e)).not.toMatch(/secret|clinic|results|who|boss|medical|leak|doe/i);
  });
  it("reads several entries, skips broken ones, and merges overlapping busy time", () => {
    const text = cal(...ev("DTSTART:20270115T100000Z", "DTEND:20270115T110000Z"), ...ev("DTSTART:garbage"), ...ev("DTEND:20270115T110000Z"), ...ev("DTSTART:20270115T103000Z", "DTEND:20270115T120000Z"), ...ev("DTSTART:20270115T120000Z", "DTEND:20270115T123000Z"),
      ...ev("DTSTART:20270115T150000Z", "DTEND:20270115T160000Z"), "BEGIN:VTODO", "DTSTART:20270116T100000Z", "END:VTODO", "BEGIN:VTIMEZONE", "BEGIN:STANDARD", "DTSTART:19701025T030000", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD", "END:VTIMEZONE");
    const e = parseIcs(text, TZ);
    expect(e).toHaveLength(4);
    expect(busyIntervals(e, ...YEAR)).toEqual([[utc(2027, 1, 15, 10), utc(2027, 1, 15, 12, 30)], [utc(2027, 1, 15, 15), utc(2027, 1, 15, 16)]]);
    expect(mergeIntervals([[5, 6], [1, 3], [2, 4], [4, 5], [8, 9]])).toEqual([[1, 6], [8, 9]]);
    expect(mergeIntervals([])).toEqual([]);
    // only what overlaps the window is returned
    expect(busyIntervals(e, utc(2027, 1, 15, 14), utc(2027, 1, 15, 15, 30))).toEqual([[utc(2027, 1, 15, 15), utc(2027, 1, 15, 16)]]);
    expect(busyIntervals(e, utc(2027, 1, 16), utc(2027, 1, 17))).toEqual([]);
  });
  it("returns nothing for text that is not a calendar, and refuses it as an upload", async () => {
    expect(parseIcs("", TZ)).toEqual([]);
    expect(parseIcs("hello world", TZ)).toEqual([]);
    expect(parseIcs("BEGIN:VEVENT\nDTSTART:20270115T100000Z", TZ)).toEqual([]); // never closed
    await expect(addIcsUpload("sub_x", "Date,Amount\n2027-01-01,5", TZ)).rejects.toMatchObject({ code: "not_a_calendar", status: 400 });
    await expect(addIcsUpload("sub_x", "", TZ)).rejects.toMatchObject({ code: "not_a_calendar" });
    await expect(addIcsUpload("sub_x", `BEGIN:VCALENDAR\n${"X".repeat(4_000_000)}`, TZ)).rejects.toMatchObject({ code: "too_large", status: 400 });
  });
});
