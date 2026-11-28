import type { Metadata, Viewport } from "next";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
import { city } from "@/lib/content";
import { SITE_URL } from "@/lib/site";
import { ServiceWorker } from "@/components/ServiceWorker";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${city.brand} — рисованная карта Уфы`, template: `%s — ${city.brand}` },
  description: city.tagline,
  applicationName: city.brand,
  openGraph: {
    type: "website",
    locale: "ru_RU",
    siteName: city.brand,
    title: `${city.brand} — рисованная карта Уфы`,
    description: city.tagline,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Рисованная карта Уфы с достопримечательностями" }],
  },
  appleWebApp: { capable: true, title: city.brand, statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#eeefe9",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <head>
        <link rel="preload" href="/fonts/onest-cyrillic-400.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="preload" href="/fonts/neucha-cyrillic-400.woff2" as="font" type="font/woff2" crossOrigin="" />
      </head>
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
