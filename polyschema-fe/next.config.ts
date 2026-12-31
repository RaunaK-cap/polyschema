import type { NextConfig } from "next";

// Without this, the live site would look for the backend on each visitor's own computer.
if (process.env.VERCEL && !process.env.NEXT_PUBLIC_API_URL)
  throw new Error("Set NEXT_PUBLIC_API_URL to the backend's address. See DEPLOY.md.");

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
