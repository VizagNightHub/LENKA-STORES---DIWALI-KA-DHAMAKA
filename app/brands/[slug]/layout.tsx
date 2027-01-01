import type { Metadata } from "next";
import { BRAND_PROFILES } from "@/data/brands";

interface BrandLayoutProps {
  children: React.ReactNode;
  params: { slug: string };
}

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const brand =
    BRAND_PROFILES.find((b) => b.slug === params.slug) || BRAND_PROFILES[0];
  return {
    title: brand.name,
    description: brand.overview.slice(0, 160),
    alternates: {
      canonical: `/brands/${encodeURIComponent(brand.slug)}`,
    },
  };
}

export default function BrandLayout({ children }: BrandLayoutProps) {
  return children;
}
