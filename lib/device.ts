import { newSecret, sha256 } from "./crypto";
import { appUrl } from "./env";

/**
 * A random id kept in an httpOnly cookie on Relay's own origin. Sources a person connects are tied to it, and a grant can
 * only read sources connected from the same browser. An app that holds a link token (its own server created it) but not
 * this cookie therefore cannot approve access to data the person connected earlier.
 */
export const DEVICE_COOKIE = "relay_device";
const VALID = /^rd_[A-Za-z0-9_-]{30,80}$/;
export const deviceIdOf = (cookieValue: string | undefined | null): string | null => (cookieValue && VALID.test(cookieValue) ? sha256(cookieValue).slice(0, 32) : null);

function cookieValue(req: Request): string | null {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === DEVICE_COOKIE) return v.join("=");
  }
  return null;
}
export const deviceFromRequest = (req: Request): string | null => deviceIdOf(cookieValue(req));

/** The device id for this request, creating one when the browser has none yet. `setCookie` must be sent back when present. */
export function ensureDevice(req: Request): { device: string; setCookie: Record<string, string> } {
  const have = deviceFromRequest(req);
  if (have) return { device: have, setCookie: {} };
  const value = newSecret("rd");
  const secure = appUrl().startsWith("https:") ? "; Secure" : "";
  return { device: deviceIdOf(value)!, setCookie: { "set-cookie": `${DEVICE_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure}` } };
}
