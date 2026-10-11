import type { Metadata, Viewport } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/bricolage-grotesque";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { AppProviders } from "@/components/layout/AppProviders";

export const metadata: Metadata = {
  title: { default: "Cobrix", template: "%s · Cobrix" },
  description: "Gestiona préstamos, rutas de cobro, caja y reportes desde el celular.",
  applicationName: "Cobrix",
  appleWebApp: { capable: true, title: "Cobrix", statusBarStyle: "black-translucent" },
  icons: { apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#0b1622",
};

// Applies the saved theme before paint to avoid a flash.
const themeScript = `try{var s=JSON.parse(localStorage.getItem('cobrix-demo')||'{}');document.documentElement.dataset.theme=(s.state&&s.state.theme)||'dark'}catch(e){document.documentElement.dataset.theme='dark'}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
