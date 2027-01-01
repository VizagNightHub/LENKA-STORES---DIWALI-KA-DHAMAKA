import type { Metadata } from "next";
import { CategoryStorefront } from "@/components/product/CategoryStorefront";

export const metadata: Metadata = {
  title: "Fashion Wear",
  description:
    "Browse streetwear, heavyweight jackets, ethnic drops, and daily essentials from LENKA STORES with Pan-India delivery.",
  alternates: {
    canonical: "/fashion-wear",
  },
};

export default function FashionWearPage() {
  return (
    <CategoryStorefront
      category="fashion-wear"
      title="Fashion Wear"
      subtitle="Festive streetwear, heavyweight jackets, and tailored drops."
      accent="#FF5D8F"
    />
  );
}
