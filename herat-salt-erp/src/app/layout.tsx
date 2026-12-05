import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Vazirmatn } from "next/font/google";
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

const INLINE_EXT_GUARD = `(function(){if(typeof window==="undefined"||window.__erpExtGuardInstalled)return;window.__erpExtGuardInstalled=true;var R=/(?:chrome|moz|safari-web)-extension:\\/\\/|Failed to connect to MetaMask|nkbihfbeogaeaoehlefnkodbefgpgknn|inpage\\.js/i;function m(v){if(!v)return false;if(typeof v==="string")return R.test(v);if(typeof v==="object"){var a=typeof v.message==="string"?v.message:"",b=typeof v.stack==="string"?v.stack:"",c=typeof v.filename==="string"?v.filename:"";if(R.test(a)||R.test(b)||R.test(c))return true;try{if(R.test(String(v)))return true}catch{}}return false}function s(e){if(!e)return false;if(m(e.filename)||m(e.message)||m(e.error)||m(e.reason)){if(typeof e.preventDefault==="function")e.preventDefault();if(typeof e.stopPropagation==="function")e.stopPropagation();if(typeof e.stopImmediatePropagation==="function")e.stopImmediatePropagation();return true}return false}var o=window.addEventListener.bind(window);o("error",s,true);o("unhandledrejection",s,true);o("error",s,false);o("unhandledrejection",s,false);window.addEventListener=function(t,l,p){if((t==="error"||t==="unhandledrejection")&&typeof l==="function"){return o(t,function(e){if(s(e))return;return l.apply(this,arguments)},p)}return o(t,l,p)};var ce=console.error;if(typeof ce==="function"){console.error=function(){for(var i=0;i<arguments.length;i++){if(m(arguments[i]))return}return ce.apply(console,arguments)}}})();`;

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
      <head>
        <script dangerouslySetInnerHTML={{ __html: INLINE_EXT_GUARD }} />
      </head>
      <body className="min-h-full">
        <SwRegistrar />
        {children}
      </body>
    </html>
  );
}
