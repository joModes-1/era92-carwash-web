import type { NextConfig } from "next";

// The desktop web app is a static single-page app: every page renders in the
// browser and talks to the same API as the phone app with a bearer token.
// `output: 'export'` builds plain HTML/JS into `out/`, which nginx serves like
// the current website, so no Node process is added to the server.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  // The round "N" dev badge sat on top of the sidebar's Phone app / Sign out row while testing.
  devIndicators: false,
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
