import type { Metadata, Viewport } from "next";
import "./globals.css";
import "@/styles/proofly-visuals.css";
import "@/styles/proofly-motion.css";
import "@/styles/proofly-overrides.css";
import { getSessionProfile } from "@/lib/db";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { MobileNav } from "@/components/mobile-nav";

export const metadata: Metadata = {
  title: {
    default: "Proofly — Real reviews. Real results. Buy with confidence.",
    template: "%s · Proofly",
  },
  description:
    "Evidence-first reviews and working discount codes for South African online shoppers. Know if it works, and whether it's legit, before you pay.",
  applicationName: "Proofly",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  keywords: [
    "South Africa",
    "product reviews",
    "discount codes",
    "Takealot",
    "SHEIN",
    "Temu",
    "Amazon",
  ],
  openGraph: {
    title: "Proofly — Real reviews. Real results.",
    description:
      "Evidence-first product reviews and working discount codes for South African online shoppers.",
    locale: "en_ZA",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0f6b45",
  width: "device-width",
  initialScale: 1,
};

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const profile = await getSessionProfile();

  return (
    <html lang="en-ZA" data-scroll-behavior="smooth">
      <body className="pb-0">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-forest focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
        >
          Skip to content
        </a>
        <SiteHeader profile={profile} />
        <main id="main">{children}</main>
        <SiteFooter profile={profile} />
        <MobileNav />
      </body>
    </html>
  );
}
