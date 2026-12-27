import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    // Contributor avatars in the footer: served through our own image route,
    // so visitors' browsers never contact GitHub (#301)
    remotePatterns: [{ protocol: "https", hostname: "avatars.githubusercontent.com", pathname: "/u/**" }],
  },
  experimental: {
    // Otherwise `next dev` writes its upgrade instructions into AGENTS.md on
    // every checkout (#306). Dependabot proposes our upgrades.
    agentUpgrade: false,
  },
};

export default nextConfig;
