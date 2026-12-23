import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo" });

export const metadata: Metadata = {
  title: "QuoteCheck",
  description: "Checks the prices, payments and other numbers in an AI car-shopping answer against what the retailer's tools returned.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body>
        <header className="site-header">
          <Link href="/">QuoteCheck</Link>
          <p>Every car here is made up. This is an independent project, not run by any retailer.</p>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
