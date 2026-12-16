import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Временные туннели для открытия dev-сервера в Telegram (npm run tg)
  allowedDevOrigins: ["*.trycloudflare.com"],
};

export default nextConfig;
