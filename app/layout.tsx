import type { Metadata, Viewport } from 'next';
import '@fontsource/press-start-2p/cyrillic.css';
import '@fontsource/press-start-2p/latin.css';
import '@fontsource/pt-mono/cyrillic.css';
import '@fontsource/pt-mono/latin.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'От ларька до торговой сети',
  description: 'Пиксельная игра про магазин, учёт и автоматизацию',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#14142b' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
