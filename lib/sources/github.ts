import { githubConfig } from "../env";
import { bad } from "../errors";
import { callJson, jsonBody, unavailable } from "./api";

const WEB = "github.com";
const API = "api.github.com";
const UA = { "user-agent": "relay", "x-github-api-version": "2022-11-28" };

export function githubAuthorizeUrl(state: string, redirectUri: string): string {
  const g = githubConfig();
  const u = new URL(`https://${WEB}/login/oauth/authorize`);
  u.search = new URLSearchParams({ client_id: g.clientId, redirect_uri: redirectUri, scope: g.scope, state, allow_signup: "false" }).toString();
  return u.toString();
}

/** One question to GitHub, with counts only. No repository names, descriptions, code or commit messages are asked for. */
const QUERY = `query { viewer { createdAt
  repositories(first: 100, ownerAffiliations: [OWNER], isFork: false, orderBy: { field: PUSHED_AT, direction: DESC }) {
    totalCount nodes { isPrivate pushedAt languages(first: 6, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name } } } } }
  contributionsCollection { totalCommitContributions totalPullRequestContributions totalPullRequestReviewContributions totalIssueContributions restrictedContributionsCount contributionCalendar { totalContributions } } } }`;

type Viewer = {
  createdAt?: string;
  repositories?: { totalCount?: number; nodes?: ({ isPrivate?: boolean; pushedAt?: string | null; languages?: { edges?: ({ size?: number; node?: { name?: string } } | null)[] } } | null)[] };
  contributionsCollection?: { totalCommitContributions?: number; totalPullRequestContributions?: number; totalPullRequestReviewContributions?: number; totalIssueContributions?: number; restrictedContributionsCount?: number; contributionCalendar?: { totalContributions?: number } };
};
const n = (v: unknown) => (typeof v === "number" && isFinite(v) && v >= 0 ? Math.floor(v) : 0);
const YEAR_MS = 365.25 * 86_400_000;

/**
 * What Relay keeps from a GitHub account: a few lines of counts. This text is the whole source; the token is given back
 * right after it is written. Language names are the only words taken from GitHub, and only if they look like a language name.
 */
export function githubSummary(v: Viewer, now = Date.now()): string {
  const repos = (v.repositories?.nodes ?? []).filter((r): r is NonNullable<typeof r> => !!r);
  const created = Date.parse(v.createdAt ?? "");
  const years = isNaN(created) ? null : Math.max(0, Math.floor((now - created) / YEAR_MS));
  const active = repos.filter((r) => r.pushedAt && now - Date.parse(r.pushedAt) < YEAR_MS).length;
  const sizes = new Map<string, number>();
  for (const r of repos) for (const e of r.languages?.edges ?? []) {
    const name = e?.node?.name ?? "";
    if (/^[A-Za-z0-9 +#.'-]{1,30}$/.test(name)) sizes.set(name, (sizes.get(name) ?? 0) + n(e?.size));
  }
  const total = [...sizes.values()].reduce((a, b) => a + b, 0);
  const langs = [...sizes].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, s]) => `${name} ${Math.round((s / total) * 100)}%`).filter((s) => !s.endsWith(" 0%"));
  const c = v.contributionsCollection ?? {};
  const owned = n(v.repositories?.totalCount), priv = repos.filter((r) => r.isPrivate).length;
  return [
    `GitHub work summary (read once from GitHub on ${new Date(now).toISOString().slice(0, 10)})`,
    years === null ? null : `- On GitHub for ${years} ${years === 1 ? "year" : "years"}.`,
    `- Own repositories Relay was allowed to see: ${owned}${owned > repos.length ? ` (the ${repos.length} most recent were read)` : ""}${priv ? `, ${priv} of them private` : ""}.`,
    `- Repositories worked on in the last 12 months: ${active}.`,
    langs.length ? `- Main languages by amount of code: ${langs.join(", ")}.` : null,
    `- Contributions in the last 12 months: ${n(c.contributionCalendar?.totalContributions)} (commits ${n(c.totalCommitContributions)}, pull requests ${n(c.totalPullRequestContributions)}, reviews ${n(c.totalPullRequestReviewContributions)}, issues ${n(c.totalIssueContributions)}).`,
    n(c.restrictedContributionsCount) ? `- Contributions GitHub counted without showing where (private work): ${n(c.restrictedContributionsCount)}.` : null,
  ].filter(Boolean).join("\n");
}

/**
 * Sign-in returns a code. Relay swaps it for a token, asks its one question, writes the summary and gives the access back.
 * By default only "read:user" is asked for: public repositories and contribution counts, private ones included as numbers.
 * Reading private repositories needs GitHub's "repo" scope, which also allows writing, so the token is never kept.
 */
export async function githubConnect(code: string, redirectUri: string): Promise<{ summary: string; revoked: boolean }> {
  const g = githubConfig();
  const tok = await callJson(WEB, `https://${WEB}/login/oauth/access_token`, jsonBody({ client_id: g.clientId, client_secret: g.clientSecret, code, redirect_uri: redirectUri }, UA), "GitHub");
  const token = tok.json?.access_token;
  if (tok.status !== 200 || typeof token !== "string") throw bad("github_failed", "GitHub did not return access. Try connecting again.");
  try {
    const res = await callJson(API, `https://${API}/graphql`, jsonBody({ query: QUERY }, { ...UA, authorization: `Bearer ${token}` }), "GitHub");
    const viewer = res.json?.data?.viewer;
    if (res.status !== 200 || !viewer || typeof viewer !== "object") throw unavailable("GitHub could not be read");
    return { summary: githubSummary(viewer as Viewer), revoked: await revoke(token) };
  } catch (e) {
    await revoke(token);
    throw e;
  }
}

/** Give the access back. If this fails the summary is still stored and the token is simply dropped; the person can remove the app in their GitHub settings. */
async function revoke(token: string): Promise<boolean> {
  const g = githubConfig();
  const basic = Buffer.from(`${g.clientId}:${g.clientSecret}`).toString("base64");
  const res = await callJson(API, `https://${API}/applications/${encodeURIComponent(g.clientId)}/grant`, { method: "DELETE", headers: { ...UA, authorization: `Basic ${basic}`, "content-type": "application/json" }, body: JSON.stringify({ access_token: token }) }, "GitHub").catch(() => null);
  return res?.status === 204;
}
