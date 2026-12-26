import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    // Contributor avatars in the footer: served through our own image route,
    // so visitors' browsers never contact GitHub (#301)
    remotePatterns: [{ protocol: "https", hostname: "avatars.githubusercontent.com", pathname: "/u/**" }],
  },
};

export default nextConfig;
