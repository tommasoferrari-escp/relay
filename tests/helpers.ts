import { type App, approveLink, createAccount, createApp, createLinkToken, setConfig } from "@/lib/apps";
import type { AppConfig } from "@/lib/config";
import { resetDb } from "@/lib/db";

export async function fresh() {
  await resetDb();
}
let n = 0;
export async function makeApp(mode: "personal" | "company", config: AppConfig = {}, origins = ["https://app.example"]): Promise<{ app: App; api_key: string }> {
  const acct = await createAccount(`dev${++n}@example.com`, "a-long-test-password", "Dev", "relay-dev");
  const made = await createApp(acct.id, { name: `Test ${n}`, mode, origins });
  made.app.config = await setConfig(made.app.id, config);
  return made;
}
export async function link(app: App, operations: string[], scope: Record<string, string[]> = {}, subject = "user-1") {
  return createLinkToken(app, { subject, operations, origin: app.origins[0], ...scope });
}
export async function consent(app: App, operations: string[], scope: Record<string, string[]> = {}, subject = "user-1", connect?: (subjectId: string) => Promise<unknown>, extra: { facts?: Record<string, Record<string, string>> } = {}) {
  const lt = await link(app, operations, scope, subject);
  if (connect) await connect(lt.subject_id);
  const { grant } = await approveLink(lt.link_token, { days: 30, timezone: "Europe/Berlin", ...extra });
  return { grant, subjectId: lt.subject_id, token: lt.link_token };
}
export const today = () => new Date().toISOString().slice(0, 10);
