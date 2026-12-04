import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Vazirmatn } from "next/font/google";
import Script from "next/script";
import { SwRegistrar } from "@/components/SwRegistrar";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const vazirmatn = Vazirmatn({
  variable: "--font-vazirmatn",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Herat Salt Mine ERP — Ghoryan & Kuhsan Operations",
  description:
    "Offline-first Salt Mine Enterprise Resource Planning, Digital Weighbridge (Kanta), Extraction Logs, and MoMP/Customs Compliance for Herat, Afghanistan.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-32x32.png", type: "image/png", sizes: "32x32" },
      { url: "/favicon-16x16.png", type: "image/png", sizes: "16x16" },
      { url: "/logo-192.png", type: "image/png", sizes: "192x192" },
    ],
    shortcut: ["/favicon.ico"],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "Herat Salt Mine ERP — Ghoryan & Kuhsan Operations",
    description:
      "Offline-first Salt Mine Enterprise Resource Planning, Digital Weighbridge (Kanta), Extraction Logs, and MoMP/Customs Compliance for Herat, Afghanistan.",
    images: [{ url: "/logo-512.png", width: 512, height: 512, alt: "Herat Salt Mine ERP Logo" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      dir="ltr"
      data-theme="dark"
      className={`${inter.variable} ${jetbrainsMono.variable} ${vazirmatn.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <Script src="/ext-guard.js" strategy="beforeInteractive" />
        <SwRegistrar />
        {children}
      </body>
    </html>
  );
}
