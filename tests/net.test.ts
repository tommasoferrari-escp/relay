import { describe, expect, it } from "vitest";
import { assertPublicHttps, isPrivateAddress } from "@/lib/net";

describe("network guard", () => {
  it("isPrivateAddress knows the private, loopback, link-local and reserved IPv4 ranges", () => {
    for (const a of ["127.0.0.1", "127.255.255.254", "10.0.0.1", "10.255.255.255", "172.16.0.1", "172.31.255.255", "192.168.0.1", "192.168.255.255", "169.254.169.254", "169.254.0.1", "0.0.0.0", "0.1.2.3",
      "100.64.0.1", "100.100.100.200", "100.127.255.255", "192.0.0.8", "198.18.0.1", "198.19.255.255", "224.0.0.1", "239.255.255.250", "240.0.0.1", "255.255.255.255"]) expect(isPrivateAddress(a), a).toBe(true);
    for (const a of ["8.8.8.8", "1.1.1.1", "93.184.216.34", "172.15.255.255", "172.32.0.1", "192.167.1.1", "192.169.1.1", "169.253.1.1", "169.255.1.1", "100.63.255.255", "100.128.0.1", "11.0.0.1", "126.255.255.255", "128.0.0.1",
      "198.17.255.255", "198.20.0.1", "223.255.255.255", "17.253.144.10"]) expect(isPrivateAddress(a), a).toBe(false);
  });
  it("isPrivateAddress knows the IPv6 equivalents, including IPv4 addresses written as IPv6", () => {
    for (const a of ["::1", "::", "fc00::1", "fd12:3456:789a::1", "FD00::1", "fe80::1", "fe80::1%en0", "febf::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "::ffff:169.254.169.254", "::FFFF:192.168.1.1"]) expect(isPrivateAddress(a), a).toBe(true);
    for (const a of ["2001:4860:4860::8888", "2606:4700:4700::1111", "2a00:1450:4001:80b::200e", "::ffff:8.8.8.8"]) expect(isPrivateAddress(a), a).toBe(false);
  });
  it("assertPublicHttps accepts ordinary https hosts and returns the parsed address", () => {
    const u = assertPublicHttps("https://api.example.com:8443/v1/orders?x=1");
    expect([u.protocol, u.hostname, u.port, u.pathname]).toEqual(["https:", "api.example.com", "8443", "/v1/orders"]);
    expect(assertPublicHttps("https://CALENDAR.Google.com/x", [/^calendar\.google\.com$/]).hostname).toBe("calendar.google.com");
    expect(assertPublicHttps("https://p12-caldav.icloud.com/published/2/abc", [/(^|\.)icloud\.com$/]).hostname).toBe("p12-caldav.icloud.com");
  });
  it("assertPublicHttps refuses other schemes, credentials, IP literals and private names", () => {
    const code = (raw: string, allow?: RegExp[]) => { try { assertPublicHttps(raw, allow); } catch (e: any) { return e.code as string; } return "accepted"; };
    for (const raw of ["http://example.com", "ftp://example.com", "file:///etc/passwd", "example.com", "", "https://", "https://user:pw@example.com", "https://user@example.com"]) expect(code(raw), raw).toBe("invalid_url");
    for (const raw of ["https://127.0.0.1", "https://10.0.0.1:8443/x", "https://169.254.169.254/latest/meta-data", "https://[::1]", "https://[fe80::1]", "https://[::ffff:10.0.0.1]", "https://2130706433", "https://0x7f000001", "https://0177.0.0.1", "https://127.1",
      "https://localhost", "https://LOCALHOST:3000", "https://intranet", "https://db.internal", "https://printer.local", "https://nas.lan", "https://router.home", "https://wiki.corp", "https://app.localhost", "https://x.test", "https://x.invalid",
      "https://metadata.google.internal", "https://metadata.azure.com", "https://instance-data.ec2.internal"]) expect(code(raw), raw).toBe("blocked_host");
    for (const raw of ["https://example.com/x.ics", "https://calendar.google.com.example.com/x", "https://notcalendar.google.com/x", "https://evilicloud.com/x"]) expect(code(raw, [/^calendar\.google\.com$/, /(^|\.)icloud\.com$/]), raw).toBe("blocked_host");
  });
});
