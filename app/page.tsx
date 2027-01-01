import type { Metadata } from "next";
import dynamic from "next/dynamic";
import { MidPageAdBanner, PromoBanner } from "@/components/ads/PromoBanner";
import { PrismaHero } from "@/components/hero/PrismaHero";
import { ProductShelf3D } from "@/components/product/ProductShelf3D";

export const metadata: Metadata = {
  title: {
    absolute: "LENKA STORES — Streetwear, Electronics & New Launches",
  },
  description:
    "Shop heavyweight streetwear, fashion wear, ANC electronics & limited-edition drops from LENKA STORES across Andhra Pradesh, Telangana & India.",
  alternates: {
    canonical: "/",
  },
};

const CategoryGrid = dynamic(() =>
  import("@/components/categories/CategoryGrid").then((m) => m.CategoryGrid)
);
const RecentlyViewedStrip = dynamic(() =>
  import("@/components/product/RecentlyViewedStrip").then(
    (m) => m.RecentlyViewedStrip
  )
);

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#101316] text-[#F8F6FA]">
      <PrismaHero />
      <PromoBanner />
      <ProductShelf3D />
      <MidPageAdBanner />
      <CategoryGrid />
      <RecentlyViewedStrip />
    </main>
  );
}
