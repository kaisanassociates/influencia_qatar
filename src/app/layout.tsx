import type { Metadata } from "next";
import { Anton, Outfit, Playfair_Display } from "next/font/google";
import "./globals.css";

const anton = Anton({ variable: "--font-anton", subsets: ["latin"], weight: "400" });
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"] });
const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"] });

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
const description = "Programming 2027: Shaping the Year Ahead — Dr. Rashid Gazzali's Influencia, a 7-hour programming workshop on 19 December 2026 at Hotel Tiara, Calicut.";

export const metadata: Metadata = {
  ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
  title: { default: "Influencia – Edition 3", template: "%s" },
  description,
  applicationName: "Influencia",
  openGraph: { type: "website", siteName: "Influencia", locale: "en_IN", title: "Influencia – Edition 3", description },
  twitter: { card: "summary_large_image", title: "Influencia – Edition 3", description },
  formatDetection: { telephone: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${anton.variable} ${playfair.variable} ${outfit.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-white focus:px-5 focus:py-3 focus:font-semibold focus:text-crimson">Skip to main content</a>
        {children}
      </body>
    </html>
  );
}
