// src/app/layout.tsx
import type { Metadata } from "next";
import { Albert_Sans } from "next/font/google";
import "./globals.css";
import { Providers } from "../components/Providers";
import SiteChrome from "../components/SiteChrome";

const albertSans = Albert_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });

export const metadata: Metadata = {
  title: "Zayan — boutiques de beauté, de mode et de bijoux au Sénégal",
  description: "Les boutiques de beauté, de mode et de bijoux du Sénégal, réunies sur Zayan.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body className={albertSans.className}>
        <Providers>
          <SiteChrome>{children}</SiteChrome>
        </Providers>
      </body>
    </html>
  );
}