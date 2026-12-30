import type { Metadata } from "next";
import { Space_Grotesk } from "next/font/google";
import { VisitorTracker } from "@/components/analytics/VisitorTracker";
import { SiteHealthTracker } from "@/components/analytics/SiteHealthTracker";
import { StorefrontAdsProvider } from "@/components/ads/StorefrontAdsProvider";
import { CartProvider } from "@/components/cart/CartProvider";
import { CustomerCareWidget } from "@/components/support/CustomerCareWidget";
import { ConditionalFooter } from "@/components/ui/ConditionalFooter";
import { MobileBottomNav } from "@/components/ui/MobileBottomNav";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const SITE_URL = "https://lenka-stores-diwali-ka-dhamaka.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "LENKA STORES",
  title: {
    default: "LENKA STORES",
    template: "%s | LENKA STORES",
  },
  description:
    "Shop LENKA STORES by Lenka Ventures (Lenka Vardhan Sai) — heavyweight streetwear, fashion wear, ANC electronics, new launches & Diwali combos across AP, Telangana & India.",
  keywords: [
    "LENKA STORES",
    "Lenka Store",
    "Lenka",
    "Lenka Ventures",
    "Lenka Vardhan Sai",
    "Diwali Ka Dhamaka",
    "Lenka Fashion Wear",
    "Lenka Electronics",
    "heavyweight streetwear India",
    "ANC audio gear",
    "Diwali firecracker combos AP Telangana",
    "Hyderabad online store",
    "Visakhapatnam online store",
  ],
  authors: [{ name: "Lenka Vardhan Sai", url: SITE_URL }],
  creator: "Lenka Vardhan Sai",
  publisher: "Lenka Ventures",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    google: "00e3XDew4RnhIASrndRNGXt_R-sCiNf8GwL47ry1Dig",
  },
  icons: {
    icon: [{ url: "/images/logo.png?v=2", type: "image/png" }],
    shortcut: "/images/logo.png?v=2",
    apple: "/images/logo.png?v=2",
  },
  openGraph: {
    title: "LENKA STORES",
    description:
      "Shop heavyweight streetwear, ANC electronics, new launches & Diwali combos from LENKA STORES by Lenka Vardhan Sai.",
    url: SITE_URL,
    siteName: "LENKA STORES",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "/images/logo.png",
        width: 1024,
        height: 1024,
        alt: "LENKA STORES Logo",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "LENKA STORES",
    description:
      "Heavyweight streetwear, ANC electronics, new launches & Diwali combos by Lenka Vardhan Sai.",
    images: ["/images/logo.png"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Store",
        "@id": `${SITE_URL}/#store`,
        name: "LENKA STORES",
        alternateName: [
          "Lenka Store",
          "Lenka",
          "Lenka Ventures",
          "Lenka Vardhan Sai Store",
        ],
        description:
          "Official storefront by Lenka Ventures and Lenka Vardhan Sai for heavyweight streetwear, fashion wear, ANC electronics, new launches, and Diwali Ka Dhamaka combos.",
        url: SITE_URL,
        logo: `${SITE_URL}/images/logo.png`,
        image: `${SITE_URL}/images/logo.png`,
        telephone: "+91-8977627028",
        email: "lenkaventures26@gmail.com",
        priceRange: "₹₹",
        founder: {
          "@type": "Person",
          name: "Lenka Vardhan Sai",
        },
        address: {
          "@type": "PostalAddress",
          addressLocality: "Hyderabad",
          addressRegion: "Telangana",
          addressCountry: "IN",
        },
        areaServed: ["Andhra Pradesh", "Telangana", "India"],
        sameAs: [
          "https://www.instagram.com/the_lenka_8116",
          "https://www.youtube.com/channel/UC0sC5Fil2UV9W24JKoafzpg",
        ],
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: `${SITE_URL}/`,
        name: "LENKA STORES",
        alternateName: ["Lenka Stores", "Lenka Store"],
        publisher: { "@id": `${SITE_URL}/#store` },
        potentialAction: {
          "@type": "SearchAction",
          target: `${SITE_URL}/shop?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };

  return (
    <html lang="en">
      <body
        className={`${spaceGrotesk.className} bg-[#101316] text-[#F8F6FA] antialiased`}
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <VisitorTracker />
        <SiteHealthTracker />
        <CartProvider>
          <StorefrontAdsProvider>
            {children}
            <ConditionalFooter />
            <MobileBottomNav />
            <CustomerCareWidget />
          </StorefrontAdsProvider>
        </CartProvider>
      </body>
    </html>
  );
}
