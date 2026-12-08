import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Image produksi minimal untuk Docker/Dokku (node server.js)
  output: "standalone",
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
