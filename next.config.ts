import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The markdown notes live outside the app directories, at the repository
  // root. They are only read while statically generating pages.
  outputFileTracingIncludes: {
    "/docs/**": ["./**/*.md"],
    "/": ["./README.md"],
  },
};

export default nextConfig;
