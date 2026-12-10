import type { NextConfig } from 'next';

// Для GitHub Pages сайт живёт по адресу /<имя-репозитория>/, поэтому в CI задаётся BASE_PATH.
// Локально (npm run dev) BASE_PATH пустой и всё работает как обычно.
const basePath = process.env.BASE_PATH ?? '';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Корень проекта — эта папка (иначе Next может подхватить чужой package-lock.json выше по дереву)
  turbopack: { root: process.cwd() },
  // Статический экспорт: игра целиком работает в браузере, сервер не нужен
  output: 'export',
  basePath,
  assetPrefix: basePath || undefined,
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
