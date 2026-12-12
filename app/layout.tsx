import type { Metadata, Viewport } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";
import "./globals.css";

// Substitutes for Signifier (display serif) and Söhne (UI sans).
const serif = Source_Serif_4({
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  variable: "--font-signifier",
  display: "swap",
});
const sans = Inter({ subsets: ["latin"], variable: "--font-sohne", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Sales Tracker", template: "%s · Sales Tracker" },
  description: "Leads, deals, contacts, and notes in one place.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
