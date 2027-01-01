import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Shop All Products",
  description:
    "Explore active collections across Fashion Wear, Electronics, New Launches, and more at LENKA STORES.",
  alternates: {
    canonical: "/shop",
  },
};

export default function ShopLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
