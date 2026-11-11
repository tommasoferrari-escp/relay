import { NO_DEVICE, addConnection, ownerOfSubject, readConnections } from "../apps";
import { RelayError, bad } from "../errors";

const MAX_DOC = 400_000;
export async function addDocument(subjectId: string, name: string, text: string, device = NO_DEVICE) {
  if (!text.trim()) throw bad("empty_file", "That file is empty");
  if (text.length > MAX_DOC) text = text.slice(0, MAX_DOC);
  if (/\u0000/.test(text.slice(0, 2000))) throw bad("not_text", "Only text files are supported (.txt, .md, .csv, .json)");
  return addConnection(ownerOfSubject(subjectId), "documents_upload", name.slice(0, 80) || "Document", text, { chars: text.length, device });
}

/**
 * One made-up person, two kinds of paper: a health summary (Tarifa ranks its tariffs against it) and a payslip and
 * contract summary (Kredito's pre-check form is suggested from it). Things the person does not have or want are written
 * with "never" or "avoids", which the ranking without a model counts against.
 */
export const SAMPLE_PROFILE = `Health summary (sample person)
- Wears glasses. New lenses and an eye test every two years.
- Dental: two fillings last year, professional cleaning twice a year.
- Physiotherapy for a knee injury from football, ten appointments.
- Never had a hospital stay or surgery.
- Never used psychotherapy or counselling.
- Avoids homeopathy, acupuncture and other alternative medicine.
- Avoids risky sports such as skiing, climbing and diving.
- Never needed treatment abroad or travel vaccinations.

Payslip and work contract summary (sample person)
- Employer: a software company in Berlin.
- Permanent contract since 2022, over 3 years with this employer.
- Net pay: €2,740 a month.
- Existing loans: one car loan.
- Lives in Berlin, Germany.`;
export const SAMPLE_LABEL = "Sample documents";
export const addSampleProfile = (subjectId: string, device = NO_DEVICE) => addConnection(ownerOfSubject(subjectId), "documents_sample", SAMPLE_LABEL, SAMPLE_PROFILE, { chars: SAMPLE_PROFILE.length, device });

/** The person's private text, used only inside compute. */
export async function documentsFor(subjectId: string, device: string, maxChars = 24_000): Promise<{ label: string; text: string }[]> {
  const cons = await readConnections(ownerOfSubject(subjectId), "documents_", device);
  if (!cons.length) throw new RelayError("no_source", 409, "This person has not shared any documents");
  const per = Math.floor(maxChars / cons.length);
  // The sample is always read as it is written above, so a sample connected before the text changed does not go stale.
  return cons.map((c) => (c.kind === "documents_sample" ? { label: SAMPLE_LABEL, text: SAMPLE_PROFILE.slice(0, per) } : { label: c.label, text: c.secret.slice(0, per) }));
}

const STOP = new Set("the a an and or of to in for on with at by from is are was were be been it this that these those as not no yes i you he she we they my your our their me him her us them do does did have has had will would can could should may might must than then so if but about into over under more most less least very much many also just only own same other such per via und der die das ein eine mit von zu im am ist sind war le la les de des du et un une il lo gli e di a".split(" "));
export function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-zà-ÿ0-9]{3,}/g) ?? []).filter((t) => !STOP.has(t)).map((t) => t.replace(/(ing|ers|er|es|s)$/, ""));
}
