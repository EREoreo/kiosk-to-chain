import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Корень проекта — эта папка (иначе Next может подхватить чужой package-lock.json выше по дереву)
  turbopack: { root: process.cwd() },
};

export default nextConfig;
