import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Without this and `agentUpgrade` below, Next.js writes an AGENTS.md file into the project.
  agentRules: false,
  // Question papers can be 10 MB. The rest is room for the other form fields.
  experimental: { serverActions: { bodySizeLimit: "11mb" }, agentUpgrade: false },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "same-origin" },
      // Browsers follow this only on a real https address, so it changes nothing on a PC.
      { key: "Strict-Transport-Security", value: "max-age=31536000" },
      { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
    ] }, { source: "/3d/:file", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
    { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Content-Security-Policy", value: "default-src 'self'" }] },
    { source: "/offline.html", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'" }] }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
