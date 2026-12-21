import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Golos_Text, Oswald, Teko } from "next/font/google";
import { AppProvider } from "@/lib/store";
import { THEME_BG, THEME_BOOT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const golos = Golos_Text({ subsets: ["latin", "cyrillic"], weight: ["400", "500", "600"], variable: "--font-golos" });
const oswald = Oswald({ subsets: ["latin", "cyrillic"], weight: ["500", "600", "700"], variable: "--font-oswald" });
const teko = Teko({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-teko" });

export const metadata: Metadata = {
  title: "Aconite",
  description: "Персональный спортивный календарь в Telegram",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: THEME_BG.light,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" suppressHydrationWarning className={`${golos.variable} ${oswald.variable} ${teko.variable}`}>
      <head>
        {/* Тема до первой отрисовки — без вспышки светлого экрана в тёмной теме */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
      </head>
      <body>
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
