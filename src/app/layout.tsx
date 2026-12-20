import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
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
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f4ef" },
    { media: "(prefers-color-scheme: dark)", color: "#1a1c17" },
  ],
};

// Applies the saved theme before paint to avoid a flash.
// "system" follows the phone: light during the day, dark at night.
const themeScript = `try{var s=JSON.parse(localStorage.getItem('cobrix-data')||localStorage.getItem('cobrix-demo')||'{}');var t=(s.state&&s.state.theme)||'system';if(t==='system')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" data-theme="light" className={GeistSans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
