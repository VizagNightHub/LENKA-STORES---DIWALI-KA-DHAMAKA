import type { Metadata } from "next";
import { CategoryStorefront } from "@/components/product/CategoryStorefront";

export const metadata: Metadata = {
  title: "Electronics",
  description:
    "Shop ANC earbuds, studio wireless headphones, and everyday tech accessories from LENKA STORES with Pan-India delivery.",
  alternates: {
    canonical: "/electronics",
  },
};

export default function ElectronicsPage() {
  return (
    <CategoryStorefront
      category="electronics"
      title="Electronics"
      subtitle="ANC earbuds, studio headphones, and sleek everyday tech."
      accent="#38BDF8"
    />
  );
}
