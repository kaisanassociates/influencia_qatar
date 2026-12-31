import type { Metadata } from "next";
import { Anton, Outfit, Playfair_Display } from "next/font/google";
import { getActiveEdition } from "@/modules/events/active-edition";
import "react-phone-number-input/style.css";
import "./globals.css";

const anton = Anton({ variable: "--font-anton", subsets: ["latin"], weight: "400" });
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"] });
const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const edition = await getActiveEdition();
  const title = `${edition.title} · ${edition.editionLabel}`;
  const description = `${edition.tagline} ${edition.dateLabel} at ${edition.venue}, ${edition.city}.`;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  return {
    ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
    title: { default: title, template: "%s" },
    description,
    applicationName: "Influencia",
    openGraph: { type: "website", siteName: "Influencia", locale: "en", title, description },
    twitter: { card: "summary_large_image", title, description },
    formatDetection: { telephone: false },
  };
}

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
