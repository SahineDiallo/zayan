// src/app/layout.tsx
import type { Metadata } from "next";
import { Albert_Sans } from "next/font/google";
import "./globals.css";
import CookieConsentBanner from "../components/CookieConsentBanner";
import DarkModeToggle from "../components/DarkModeToggle";
import ExitIntentPopup from "../components/ExitIntentPopup";
import Footer from "../components/Footer";
import Header from "../components/Header";
import { Providers } from "../components/Providers";

const albertSans = Albert_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: "Zayan - La cosmétique du Sénégal, réunie",
  description: "Marketplace de cosmétiques rassemblant des vendeurs de Dakar et du Sénégal.",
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
          <Header />
          
          {/* Main Content injected here */}
          <main className="min-h-screen">
            {children}
          </main>

          <Footer />

          <DarkModeToggle />
          <CookieConsentBanner />
          <ExitIntentPopup />
        </Providers>
      </body>
    </html>
  );
}