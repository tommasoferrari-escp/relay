import type { NextConfig } from "next";

// Consent and receipt pages carry a bearer token in the URL and must never be framed.
const lockedDown = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Cache-Control", value: "no-store" },
];

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  poweredByHeader: false,
  // No floating dev badge: the local site is also used for live demos and screenshots.
  devIndicators: false,
  async headers() {
    return [
      { source: "/connect/:path*", headers: lockedDown },
      { source: "/r/:path*", headers: lockedDown },
      { source: "/console/:path*", headers: lockedDown },
      { source: "/(.*)", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }] },
    ];
  },
};

export default config;
