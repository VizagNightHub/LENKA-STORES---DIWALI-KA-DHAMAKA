import { PromoBanner } from "@/components/ads/PromoBanner";
import { CategoryGrid } from "@/components/categories/CategoryGrid";
import { PrismaHero } from "@/components/hero/PrismaHero";
import { ProductShelf3D } from "@/components/product/ProductShelf3D";
import { RecentlyViewedStrip } from "@/components/product/RecentlyViewedStrip";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#101316] text-[#F8F6FA]">
      <PrismaHero />
      <PromoBanner />
      <ProductShelf3D />
      <CategoryGrid />
      <RecentlyViewedStrip />
    </main>
  );
}
