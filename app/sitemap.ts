import type { MetadataRoute } from "next";
import {
  fetchActiveSeoProducts,
  fetchDisabledCategorySlugs,
  SITE_URL,
} from "@/lib/seo";
import { FIREWORKS_BOOKING_ENABLED, isFireworksCategory } from "@/lib/storeGuards";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [disabledCategories, products] = await Promise.all([
    fetchDisabledCategorySlugs(),
    fetchActiveSeoProducts(),
  ]);

  const staticRoutes = [
    "",
    "/shop",
    "/fashion-wear",
    "/electronics",
    "/new-launch",
    "/about",
    "/contact",
    "/help",
    "/track-order",
    "/privacy",
    "/terms",
    "/brands/lenka-stores",
    "/brands/lenka-ventures",
    "/brands/lenka-design-studios",
    "/brands/lenka-capital",
    "/brands/lenka-ascend",
  ].filter((route) => {
    const slug = route.replace(/^\//, "");
    if (!FIREWORKS_BOOKING_ENABLED && isFireworksCategory(slug)) return false;
    if (slug && disabledCategories.has(slug)) return false;
    return true;
  });

  const now = new Date();
  const staticEntries: MetadataRoute.Sitemap = staticRoutes.map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: now,
    changeFrequency: route === "" || route === "/shop" ? "daily" : "weekly",
    priority: route === "" ? 1 : route === "/shop" ? 0.9 : 0.8,
  }));

  const productEntries: MetadataRoute.Sitemap = products.map((p) => ({
    url: `${SITE_URL}/product/${encodeURIComponent(p.id)}`,
    lastModified: p.updatedAt ? new Date(p.updatedAt) : now,
    changeFrequency: "weekly",
    priority: 0.7,
  }));

  return [...staticEntries, ...productEntries];
}
