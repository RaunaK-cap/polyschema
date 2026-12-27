import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  // The default corner covers the chat input.
  devIndicators: { position: "bottom-right" },
  // Lets a phone on the same Wi-Fi open the dev server. Update it if this IP changes.
  allowedDevOrigins: ["10.110.233.53"],
  cacheComponents: true,
  partialPrefetching: true,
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
