import type { Metadata } from "next";
import { CategoryStorefront } from "@/components/product/CategoryStorefront";

export const metadata: Metadata = {
  title: "New Launch",
  description:
    "Discover limited-edition releases, curated drops, and new arrivals at LENKA STORES.",
  alternates: {
    canonical: "/new-launch",
  },
};

export default function NewLaunchPage() {
  return (
    <CategoryStorefront
      category="new-launch"
      title="New Launch"
      subtitle="Limited-edition D-27 releases and exclusive festive bundles."
      accent="#A78BFA"
    />
  );
}
