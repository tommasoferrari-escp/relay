"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addAgent, issueAgentToken, removeAgent, setAgentQuestions } from "@/lib/agents";
import { addConnection, createAccount, createApp, createLinkToken, deleteConnection, getGrant, listConnections, login, mintAgentToken, ownerOfApp, revokeGrant, rotateKey, setAllowFields, setConfig, setOrigins } from "@/lib/apps";
import { verifyChain } from "@/lib/audit";
import { logoFromSite, setBranding } from "@/lib/branding";
import { runOperation } from "@/lib/engine";
import { appUrl } from "@/lib/env";
import { RelayError, bad } from "@/lib/errors";
import { addPack, packFor } from "@/lib/packs";
import { clearSession, requireAccount, requireApp, setSession } from "@/lib/session";
import { connectorName, connectorType, testCompanySecret, validateCompanySecret } from "@/lib/sources/company";

export type ActionState = { ok?: boolean; error?: string; data?: Record<string, any> } | null;
const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
async function guard(fn: () => Promise<ActionState>): Promise<ActionState> {
  try { return await fn(); } catch (e) {
    if (e instanceof RelayError) return { error: e.message };
    if ((e as { digest?: string })?.digest?.startsWith?.("NEXT_")) throw e; // redirects and not-found pass through
    console.error("[relay] console action failed", e);
    return { error: "Something went wrong. Try again." };
  }
}
function parseJson(text: string, what: string): any {
  try { return JSON.parse(text || "{}"); } catch { throw bad("invalid_json", `${what} is not valid JSON`); }
}

export async function signupAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const a = await createAccount(s(fd, "email"), String(fd.get("password") ?? ""), s(fd, "name"), s(fd, "code"));
    await setSession(a.id);
    redirect("/console");
  });
}
export async function loginAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const a = await login(s(fd, "email"), String(fd.get("password") ?? ""));
    await setSession(a.id);
    redirect("/console");
  });
}
export async function logoutAction(): Promise<void> {
  await clearSession();
  redirect("/console/login");
}

export async function createAppAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const account = await requireAccount();
    const origins = s(fd, "origins").split(/[\s,]+/).filter(Boolean);
    const { app, api_key } = await createApp(account.id, { name: s(fd, "name"), mode: s(fd, "mode"), origins });
    revalidatePath("/console");
    return { ok: true, data: { app_id: app.id, api_key, name: app.name } };
  });
}
export async function rotateKeyAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { app } = await requireApp(s(fd, "app_id"));
    return { ok: true, data: { api_key: await rotateKey(app.id) } };
  });
}
export async function saveOriginsAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { app } = await requireApp(s(fd, "app_id"));
    await setOrigins(app.id, s(fd, "origins").split(/[\s,]+/).filter(Boolean));
    revalidatePath(`/console/apps/${app.id}`);
    return { ok: true };
  });
}
export async function saveConfigAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { app } = await requireApp(s(fd, "app_id"));
    await setConfig(app.id, parseJson(String(fd.get("config") ?? ""), "The configuration"));
    revalidatePath(`/console/apps/${app.id}`);
    return { ok: true };
  });
}
export async function addConnectorAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { app } = await requireApp(s(fd, "app_id"));
    const type = s(fd, "type");
    const header = { header_name: s(fd, "header_name") || undefined, header_value: String(fd.get("header_value") ?? "") };
    const secret = validateCompanySecret({ type, url: s(fd, "url"), base_url: s(fd, "base_url"), key: String(fd.get("key") ?? ""), token: String(fd.get("token") ?? ""), preset: s(fd, "preset"), account: s(fd, "account"), user: s(fd, "user"), ...header });
    await testCompanySecret(secret);
    const con = await addConnection(ownerOfApp(app.id), `company_${secret.type}`, s(fd, "label") || connectorName(secret), JSON.stringify(secret), { type: connectorType(secret) });
    revalidatePath(`/console/apps/${app.id}`);
    return { ok: true, data: { connector_id: con.id } };
  });
}
/** Add ticked ready-made questions for one connected tool. They become ordinary registered questions; no agent gets them by this. */
export async function addPackAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { app } = await requireApp(s(fd, "app_id"));
    const con = (await listConnections(ownerOfApp(app.id))).find((c) => c.id === s(fd, "connector_id"));
    const pack = con && packFor(String(con.meta?.type ?? ""));
    if (!con || !pack) throw bad("unknown_pack", "There are no ready-made questions for that tool");
    const { config, added } = addPack(app.config, pack, con.id, fd.getAll("q").map(String));
    if (!added) throw bad("nothing_to_add", "Tick at least one question you do not have yet");
    await setConfig(app.id, config);
    revalidatePath(`/console/apps/${app.id}`);
    return { ok: true };
  });
}
export async function deleteConnectorAction(fd: FormData): Promise<void> {
  const { app } = await requireApp(s(fd, "app_id"));
  await deleteConnection(ownerOfApp(app.id), s(fd, "connector_id"));
  revalidatePath(`/console/apps/${app.id}`);
}
/** A company's agents: add one with the questions it may ask, change those questions, hand out its token, remove it. */
export async function addAgentAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { app } = await requireApp(s(fd, "app_id"));
    const { agent } = await addAgent(app, { name: s(fd, "name"), checks: fd.getAll("checks").map(String), aggregates: fd.getAll("aggregates").map(String), lookups: fd.getAll("lookups").map(String), days: Number(s(fd, "days")) || 90 });
    const t = await issueAgentToken(app, agent.id);
    revalidatePath(`/console/apps/${app.id}`);
    return { ok: true, data: { name: agent.name, slug: agent.slug, agent_token: t.agent_token, mcp_url: t.mcp_url } };
  });
}
export async function saveAgentQuestionsAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { app } = await requireApp(s(fd, "app_id"));
    await setAgentQuestions(app, s(fd, "agent_id"), { checks: fd.getAll("checks").map(String), aggregates: fd.getAll("aggregates").map(String), lookups: fd.getAll("lookups").map(String) });
    revalidatePath(`/console/apps/${app.id}`);
    return { ok: true };
  });
}
export async function agentTokenAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { app } = await requireApp(s(fd, "app_id"));
    const t = await issueAgentToken(app, s(fd, "agent_id"));
    revalidatePath(`/console/apps/${app.id}`);
    return { ok: true, data: { name: t.agent.name, slug: t.agent.slug, agent_token: t.agent_token, mcp_url: t.mcp_url } };
  });
}
export async function removeAgentAction(fd: FormData): Promise<void> {
  const { app } = await requireApp(s(fd, "app_id"));
  await removeAgent(app, s(fd, "agent_id")).catch((e) => { if (!(e instanceof RelayError)) throw e; });
  revalidatePath(`/console/apps/${app.id}`);
}
export async function testLinkAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { app } = await requireApp(s(fd, "app_id"));
    const operations = fd.getAll("operations").map(String);
    const lt = await createLinkToken(app, { subject: s(fd, "subject") || "console-test-user", operations, origin: appUrl(), candidate_sets: Object.keys(app.config.candidate_sets ?? {}).slice(0, 5), aggregates: Object.keys(app.config.aggregates ?? {}).filter((id) => app.config.aggregates![id].kind === "personal").slice(0, 5), profiles: Object.keys(app.config.profiles ?? {}).slice(0, 5) }, { fromConsole: true });
    return { ok: true, data: { connect_url: `${appUrl()}/connect/${lt.link_token}` } };
  });
}
export async function revokeGrantAction(fd: FormData): Promise<void> {
  const { app } = await requireApp(s(fd, "app_id"));
  const grant = await getGrant(s(fd, "grant_id"));
  if (grant && grant.app_id === app.id) await revokeGrant(grant, "console");
  revalidatePath(`/console/apps/${app.id}`);
}
export async function mintAgentTokenAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { app } = await requireApp(s(fd, "app_id"));
    const grant = await getGrant(s(fd, "grant_id"));
    if (!grant || grant.app_id !== app.id || grant.revoked_at || grant.expires_at <= Date.now()) throw bad("grant_inactive", "That grant is not active");
    return { ok: true, data: { agent_token: await mintAgentToken(grant), mcp_url: `${appUrl()}/api/mcp` } };
  });
}
export async function runAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { app } = await requireApp(s(fd, "app_id"));
    const r = await runOperation({ app, grantId: s(fd, "grant_id"), operation: s(fd, "operation"), input: parseJson(String(fd.get("input") ?? ""), "The input"), channel: "console" });
    revalidatePath(`/console/apps/${app.id}`);
    return { ok: true, data: r as unknown as Record<string, any> };
  });
}
export async function verifyLogAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { app } = await requireApp(s(fd, "app_id"));
    return { ok: true, data: await verifyChain(`a:${app.id}`) };
  });
}

/** A company's switch for field lookups. Off by default; only a signed-in owner can change it, here. */
export async function setAllowFieldsAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { app } = await requireApp(s(fd, "app_id"));
    if (app.mode !== "company") throw bad("wrong_mode", "Field lookups are for company-mode apps");
    await setAllowFields(app.id, s(fd, "on") === "true");
    revalidatePath(`/console/apps/${app.id}`);
    return { ok: true };
  });
}

/** Branding of the approval window: upload a logo, fetch it from the company's website, or remove it; show or hide "Secured by Relay". */
export async function saveBrandingAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { app } = await requireApp(s(fd, "app_id"));
    const intent = s(fd, "intent");
    const hide = fd.get("hide_relay") === "on";
    let branding;
    if (intent === "remove") branding = await setBranding(app.id, { logo: null, hide_relay: hide });
    else if (intent === "fetch") { const got = await logoFromSite(s(fd, "website")); branding = await setBranding(app.id, { logo: got.logo, source: got.source, hide_relay: hide }); }
    else { const logo = String(fd.get("logo") ?? ""); branding = await setBranding(app.id, { ...(logo ? { logo, source: "upload" } : {}), hide_relay: hide }); }
    revalidatePath(`/console/apps/${app.id}`);
    return { ok: true, data: { logo: branding.logo ?? null, hide_relay: !!branding.hide_relay, source: branding.source ?? null } };
  });
}
