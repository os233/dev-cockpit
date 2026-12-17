import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  devIndicators: false,
  poweredByHeader: false,
  // 避免 next dev 自动在项目根目录写入 AGENTS.md
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
