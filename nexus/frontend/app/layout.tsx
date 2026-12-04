import type { Metadata, Viewport } from "next";
import Shell from "@/components/Shell";
import "./globals.css";

const device = process.env.NEXT_PUBLIC_DEVICE === "1";
const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const metadata: Metadata = {
  title: "NEXUS AI",
  description: "Личная интеллектуальная система управления бизнесом",
  robots: { index: false, follow: false },
  // Версия для iPad: «Поделиться → На экран Домой» превращает NEXUS в приложение.
  ...(device ? {
    manifest: `${base}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: "NEXUS AI", statusBarStyle: "black-translucent" as const },
    icons: { icon: `${base}/icons/icon-192.png`, apple: `${base}/icons/apple-touch-icon.png` },
  } : {}),
};

export const viewport: Viewport = { themeColor: "#05060a", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
