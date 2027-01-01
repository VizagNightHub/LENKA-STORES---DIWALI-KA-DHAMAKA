import type { Metadata } from "next";
import { CategoryStorefront } from "@/components/product/CategoryStorefront";
import {
  FIREWORKS_BOOKING_ENABLED,
  isFireworksCategory,
} from "@/lib/storeGuards";

interface CustomCategoryPageProps {
  params: { category: string };
}

function formatSlugTitle(slug: string): string {
  return slug
    .replace(/-/g, " ")
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

export async function generateMetadata({
  params,
}: CustomCategoryPageProps): Promise<Metadata> {
  const slug = decodeURIComponent(params.category || "");
  const title = formatSlugTitle(slug);
  const blocked = !FIREWORKS_BOOKING_ENABLED && isFireworksCategory(slug);

  return {
    title: blocked ? `${title} (Unavailable)` : title,
    description: blocked
      ? "This category is currently unavailable pending legal clearance."
      : `Explore the ${title} collection at LENKA STORES.`,
    alternates: {
      canonical: `/${encodeURIComponent(slug)}`,
    },
    ...(blocked ? { robots: { index: false, follow: false } } : {}),
  };
}

export default function CustomCategoryPage({ params }: CustomCategoryPageProps) {
  const slug = decodeURIComponent(params.category || "");
  const title = formatSlugTitle(slug);

  return (
    <CategoryStorefront
      category={slug}
      title={title}
      subtitle="Curated collection from LENKA STORE."
    />
  );
}
