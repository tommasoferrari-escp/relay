import { NO_DEVICE, addConnection, ownerOfSubject, readConnections } from "../apps";
import { RelayError, bad } from "../errors";

const MAX_DOC = 400_000;
export async function addDocument(subjectId: string, name: string, text: string, device = NO_DEVICE) {
  if (!text.trim()) throw bad("empty_file", "That file is empty");
  if (text.length > MAX_DOC) text = text.slice(0, MAX_DOC);
  if (/\u0000/.test(text.slice(0, 2000))) throw bad("not_text", "Only text files are supported (.txt, .md, .csv, .json)");
  return addConnection(ownerOfSubject(subjectId), "documents_upload", name.slice(0, 80) || "Document", text, { chars: text.length, device });
}

export const SAMPLE_PROFILE = `Notes and history (sample person)
- Home city: Berlin. Usually flies from BER. Prefers trains for trips under 6 hours.
- Vegetarian for eight years. Loves Italian and Japanese food, avoids fast food chains.
- Weekend habits: hiking in Saxon Switzerland, bouldering twice a week, long bike rides in summer.
- Recently booked: a cabin near a lake in Brandenburg, a climbing course, a sourdough baking class.
- Reading list: trail guides for the Dolomites, a book on wild swimming, cycling routes along the Elbe.
- Dislikes: crowded beach resorts, nightclubs, shopping trips, long museum queues.
- Budget: mid-range. Typical weekend trip costs 250 to 400 euros.
- Travels mostly with one friend. No kids. Has a dog that comes along when possible.
- Learning Spanish, level A2. Would like more practice.`;
export const addSampleProfile = (subjectId: string, device = NO_DEVICE) => addConnection(ownerOfSubject(subjectId), "documents_sample", "Sample notes", SAMPLE_PROFILE, { chars: SAMPLE_PROFILE.length, device });

/** The person's private text, used only inside compute. */
export async function documentsFor(subjectId: string, device: string, maxChars = 24_000): Promise<{ label: string; text: string }[]> {
  const cons = await readConnections(ownerOfSubject(subjectId), "documents_", device);
  if (!cons.length) throw new RelayError("no_source", 409, "This person has not shared any documents");
  const per = Math.floor(maxChars / cons.length);
  return cons.map((c) => ({ label: c.label, text: c.secret.slice(0, per) }));
}

const STOP = new Set("the a an and or of to in for on with at by from is are was were be been it this that these those as not no yes i you he she we they my your our their me him her us them do does did have has had will would can could should may might must than then so if but about into over under more most less least very much many also just only own same other such per via und der die das ein eine mit von zu im am ist sind war le la les de des du et un une il lo gli e di a".split(" "));
export function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-zà-ÿ0-9]{3,}/g) ?? []).filter((t) => !STOP.has(t)).map((t) => t.replace(/(ing|ers|er|es|s)$/, ""));
}
