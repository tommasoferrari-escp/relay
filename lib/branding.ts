import { one, q } from "./db";
import { bad } from "./errors";
import { assertPublicHttps, assertResolvesPublic } from "./net";

/** How a company's approval window looks: its own logo in place of Relay's, and whether the "Secured by Relay" line shows. */
export type Branding = { logo?: string; hide_relay?: boolean; source?: string };

const MAX_LOGO_BYTES = 150_000;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml", "image/x-icon", "image/vnd.microsoft.icon", "image/gif"];

/** A logo is kept as a data address and only ever shown inside an <img>, where scripts in an SVG cannot run. */
export function assertLogo(dataUrl: unknown): string {
  const m = typeof dataUrl === "string" ? /^data:([a-z0-9.+/-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl) : null;
  if (!m || !IMAGE_TYPES.includes(m[1])) throw bad("invalid_logo", "The logo must be a PNG, JPEG, WebP, SVG or ICO image");
  if (Math.floor(m[2].length * 0.75) > MAX_LOGO_BYTES) throw bad("invalid_logo", "The logo must be smaller than 150 KB");
  return dataUrl as string;
}

export async function getBranding(appId: string): Promise<Branding> {
  const row = await one<{ branding: Branding | null }>("select branding from apps where id = $1", [appId]);
  return row?.branding ?? {};
}
export async function setBranding(appId: string, next: { logo?: string | null; hide_relay?: boolean; source?: string }): Promise<Branding> {
  const cur = await getBranding(appId);
  const out: Branding = { ...cur };
  if (next.logo === null) { delete out.logo; delete out.source; }
  else if (next.logo !== undefined) { out.logo = assertLogo(next.logo); out.source = next.source ?? "upload"; }
  if (next.hide_relay !== undefined) out.hide_relay = !!next.hide_relay;
  await q("update apps set branding = $1::text::jsonb where id = $2", [JSON.stringify(out), appId]);
  return out;
}

/** Fetch a public https address, following at most four redirects by hand so every hop is checked before it is called. */
async function guardedGet(start: URL, accept: string, maxBytes: number): Promise<{ url: URL; type: string; bytes: Buffer }> {
  let url = start;
  for (let hop = 0; hop < 5; hop++) {
    await assertResolvesPublic(url.hostname);
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(6000), headers: { accept, "user-agent": "RelayLogoFetcher/1.0" } });
    if (res.status >= 300 && res.status < 400) {
      const to = res.headers.get("location");
      await res.body?.cancel();
      if (!to) throw bad("site_unreachable", "That website could not be read");
      url = assertPublicHttps(new URL(to, url).toString());
      continue;
    }
    if (!res.ok) { await res.body?.cancel(); throw bad("site_unreachable", "That website could not be read"); }
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) { await reader.cancel(); throw bad("too_large", "That was larger than allowed"); }
        chunks.push(value);
      }
    }
    return { url, type: (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase(), bytes: Buffer.concat(chunks) };
  }
  throw bad("site_unreachable", "That website redirects too many times");
}

async function fetchImage(url: URL): Promise<string> {
  const r = await guardedGet(url, "image/*", MAX_LOGO_BYTES);
  if (!IMAGE_TYPES.includes(r.type)) throw bad("logo_not_found", "That site's logo is not an image we can use");
  return `data:${r.type};base64,${r.bytes.toString("base64")}`;
}

const attr = (tag: string, name: string) => new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag)?.slice(2).find((v) => v !== undefined) ?? "";

/** Rank the icons a page declares: a touch icon or an SVG first, then the largest declared size. */
export function pickIcon(html: string, base: URL): URL[] {
  const found: { url: URL; score: number }[] = [];
  for (const tag of html.slice(0, 400_000).match(/<link\b[^>]*>/gi) ?? []) {
    const rel = attr(tag, "rel").toLowerCase();
    const href = attr(tag, "href");
    if (!href || !/\b(icon|apple-touch-icon|mask-icon)\b/.test(rel)) continue;
    let url: URL;
    try { url = new URL(href, base); } catch { continue; }
    if (url.protocol !== "https:") continue;
    const size = Number(/(\d+)x\d+/.exec(attr(tag, "sizes"))?.[1] ?? 0);
    const score = (rel.includes("apple-touch-icon") ? 300 : 0) + (/\.svg(\?|$)/i.test(url.pathname) ? 250 : 0) + Math.min(size, 512) + (rel.includes("mask-icon") ? -200 : 0);
    found.push({ url, score });
  }
  found.sort((a, b) => b.score - a.score);
  return [...found.map((f) => f.url), new URL("/favicon.ico", base)];
}

/** Read a company's website and take its declared icon as the logo. Only public https addresses are ever fetched. */
export async function logoFromSite(raw: string): Promise<{ logo: string; source: string }> {
  const text = String(raw ?? "").trim();
  if (!text) throw bad("invalid_url", "Enter your website address");
  const first = assertPublicHttps(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  const tries = [first];
  if (!first.hostname.startsWith("www.")) { const w = new URL(first); w.hostname = `www.${first.hostname}`; tries.push(w); }
  let html = "", base: URL | null = null;
  for (const u of tries) {
    try {
      const r = await guardedGet(u, "text/html", 1_500_000);
      html = r.bytes.toString("utf8"); base = r.url; break;
    } catch { /* try the next spelling */ }
  }
  if (!base) throw bad("site_unreachable", "That website could not be read. Check the address, or upload a logo file instead.");
  for (const icon of pickIcon(html, base).slice(0, 4)) {
    try {
      const safe = assertPublicHttps(icon.toString());
      return { logo: assertLogo(await fetchImage(safe)), source: base.hostname };
    } catch { /* try the next icon */ }
  }
  throw bad("logo_not_found", "No usable logo was found on that website. Upload a logo file instead.");
}

/** A plain letter mark, used for the made-up demo apps. */
export function monogram(name: string, bg: string, fg: string): string {
  const letter = (name.trim()[0] ?? "R").toUpperCase().replace(/[^A-Z0-9]/, "R");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${bg}"/><text x="32" y="43" text-anchor="middle" font-family="system-ui,sans-serif" font-size="32" font-weight="600" fill="${fg}">${letter}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}
