import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { type Account, type App, getAccount, getApp } from "./apps";
import { hmac, safeEqual } from "./crypto";

const NAME = "relay_session";
const TTL = 14 * 86_400;

export async function setSession(accountId: string): Promise<void> {
  const exp = Date.now() + TTL * 1000;
  (await cookies()).set(NAME, `${accountId}.${exp}.${hmac("session", `${accountId}.${exp}`)}`, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: TTL });
}
export async function clearSession(): Promise<void> {
  (await cookies()).delete(NAME);
}
export async function currentAccount(): Promise<Account | null> {
  const raw = (await cookies()).get(NAME)?.value;
  if (!raw) return null;
  const [id, exp, sig] = raw.split(".");
  if (!id || !exp || !sig || Number(exp) < Date.now() || !safeEqual(sig, hmac("session", `${id}.${exp}`))) return null;
  return getAccount(id);
}
export async function requireAccount(): Promise<Account> {
  const a = await currentAccount();
  if (!a) redirect("/console/login");
  return a;
}
/** The app, only if it belongs to the signed-in account. Otherwise it does not exist as far as the caller can tell. */
export async function requireApp(appId: string): Promise<{ account: Account; app: App }> {
  const account = await requireAccount();
  const app = await getApp(appId);
  if (!app || app.account_id !== account.id) notFound();
  return { account, app };
}
