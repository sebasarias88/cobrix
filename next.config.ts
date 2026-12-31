import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;

// In `pnpm dev`, gives the app local copies of the Cloudflare bindings (KV for photos) and .dev.vars secrets.
import("@opennextjs/cloudflare").then((m) => m.initOpenNextCloudflareForDev());
