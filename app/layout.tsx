import type { Metadata } from "next";
import { Space_Grotesk } from "next/font/google";
import { VisitorTracker } from "@/components/analytics/VisitorTracker";
import { CartProvider } from "@/components/cart/CartProvider";
import { ConditionalFooter } from "@/components/ui/ConditionalFooter";
import { MobileBottomNav } from "@/components/ui/MobileBottomNav";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://lenka-stores-diwali-ka-dhamaka.vercel.app"),
  title: "LENKA STORES",
  description:
    "LENKA STORES — Official storefront by Lenka Ventures for Fashion Wear, ANC Electronics, New Launches, and Seasonal Combos across India.",
  verification: {
    google: "00e3XDew4RnhIASrndRNGXt_R-sCiNf8GwL47ry1Dig",
  },
  icons: {
    icon: "/favicon.svg",
    apple: "/images/logo.png",
  },
  openGraph: {
    title: "LENKA STORES",
    description:
      "LENKA STORES — Official storefront by Lenka Ventures for Fashion Wear, ANC Electronics, New Launches, and Seasonal Combos across India.",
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
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={`${spaceGrotesk.className} bg-[#101316] text-[#F8F6FA] antialiased`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Store",
              name: "LENKA STORES",
              alternateName: "Lenka Ventures",
              url: "https://lenka-stores-diwali-ka-dhamaka.vercel.app",
              logo: "https://lenka-stores-diwali-ka-dhamaka.vercel.app/images/logo.png",
              telephone: "+91-8977627028",
              email: "vardhansai8116@gmail.com",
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
            }),
          }}
        />
        <VisitorTracker />
        <CartProvider>
          {children}
          <ConditionalFooter />
          <MobileBottomNav />
        </CartProvider>
      </body>
    </html>
  );
}
