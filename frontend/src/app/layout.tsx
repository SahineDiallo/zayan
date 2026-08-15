// src/app/layout.tsx
import type { Metadata } from "next";
import { DM_Sans } from "next/font/google";
import "./globals.css";
import Footer from "../components/Footer";
import Header from "../components/Header";
import { Providers } from "../components/Providers";

const inter = DM_Sans({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Univers Cosmetics - Révélez votre beauté",
  description: "Boutique de cosmétiques en ligne.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body className={inter.className}>
        <Providers>
          <Header />
          
          {/* Main Content injected here */}
          <main className="min-h-screen">
            {children}
          </main>

          <Footer />

        </Providers>
      </body>
    </html>
  );
}