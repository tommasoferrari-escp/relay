import type { NextConfig } from "next";

// Consent and receipt pages carry a bearer token in the URL and must never be framed.
const lockedDown = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Cache-Control", value: "no-store" },
];

// The approval window may be shown as a dialog inside a page on Relay's own origin (the demos), and nowhere else.
// Other sites get it as a separate pop-up window, so a page can never draw over or disguise the Allow button.
const sameOriginDialog = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Cache-Control", value: "no-store" },
];

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  poweredByHeader: false,
  // No floating dev badge: the local site is also used for live demos and screenshots.
  devIndicators: false,
  // Three demos were replaced. Their old addresses lead to the new pages.
  async redirects() {
    return [
      { source: "/demo/coach", destination: "/demo/rent", permanent: true },
      { source: "/demo/trips", destination: "/demo/insurance", permanent: true },
      { source: "/demo/assistant", destination: "/demo/loan", permanent: true },
    ];
  },
  async headers() {
    return [
      { source: "/connect/:path*", headers: sameOriginDialog },
      { source: "/r/:path*", headers: lockedDown },
      { source: "/console/:path*", headers: lockedDown },
      { source: "/(.*)", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }] },
    ];
  },
};

export default config;
