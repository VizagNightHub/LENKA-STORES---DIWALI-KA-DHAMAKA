import { slugifyCategory } from "@/data/masterCategories";

/**
 * Global kill-switch for online fireworks / firecracker booking, cart additions,
 * checkout submission, and active promotions. Underlying code and data are
 * preserved intact pending legal clearance.
 */
export const FIREWORKS_BOOKING_ENABLED = false;
export const FIREWORKS_UNAVAILABLE_TITLE =
  "Unavailable pending legal clearance";
export const FIREWORKS_UNAVAILABLE_MESSAGE =
  "Fireworks, firecracker, and Diwali Ka Dhamaka combo bookings are currently unavailable pending legal clearance. Please explore our other active collections.";

const FIREWORKS_SLUGS = new Set([
  "diwali-ka-dhamaka",
  "fireworks",
  "firework",
  "firecracker",
  "firecrackers",
  "cracker",
  "crackers",
  "diwali-cracker",
  "diwali-crackers",
  "diwali-combos",
  "diwali-combo",
  "sivakasi",
  "sivakasi-crackers",
]);

const FIREWORKS_TEXT_PATTERN =
  /\b(firework|fireworks|firecracker|firecrackers|cracker|crackers|sivakasi|diwali[\s-]+ka[\s-]+dhamaka|diwali[\s-]+dhamaka|dhamaka[\s-]+pack|dhamaka[\s-]+combo|dhamaka27)\b/i;

export function isFireworksCategory(category?: string | null): boolean {
  if (!category) return false;
  const slug = slugifyCategory(String(category).replace(/^\/+/, ""));
  if (!slug) return false;
  if (FIREWORKS_SLUGS.has(slug)) return true;
  return (
    slug.includes("firework") ||
    slug.includes("firecracker") ||
    slug.includes("diwali-ka-dhamaka") ||
    slug.includes("diwali-cracker") ||
    slug.includes("sivakasi")
  );
}

export function isFireworksText(text?: string | null): boolean {
  if (!text) return false;
  return FIREWORKS_TEXT_PATTERN.test(String(text));
}

export function isFireworksProduct(item?: {
  category?: string | null;
  subcategory?: string | null;
  name?: string | null;
  title?: string | null;
  tagline?: string | null;
  subtitle?: string | null;
} | null): boolean {
  if (!item) return false;
  if (isFireworksCategory(item.category)) return true;
  if (isFireworksCategory(item.subcategory)) return true;
  const combined = [item.name, item.title, item.tagline, item.subtitle]
    .filter(Boolean)
    .join(" ");
  return isFireworksText(combined);
}

export function isFireworksAd(ad?: {
  title?: string | null;
  subtitle?: string | null;
  badge?: string | null;
  couponCode?: string | null;
  targetCategorySlug?: string | null;
  href?: string | null;
} | null): boolean {
  if (!ad) return false;
  if (isFireworksCategory(ad.targetCategorySlug)) return true;
  if (
    ad.href &&
    (isFireworksCategory(ad.href) ||
      /diwali-ka-dhamaka|firework|firecracker|cracker/i.test(ad.href))
  ) {
    return true;
  }
  const combined = [ad.title, ad.subtitle, ad.badge, ad.couponCode]
    .filter(Boolean)
    .join(" ");
  return isFireworksText(combined);
}

/**
 * Bidirectional category slug aliases so storefront pages like `/fashion-wear`
 * and admin/extended catalog slugs like `fashion` stay in sync without
 * renaming stored Firestore documents.
 */
const CATEGORY_ALIAS_GROUPS: Record<string, string[]> = {
  "fashion-wear": ["fashion-wear", "fashion"],
  electronics: ["electronics", "electronics-and-gadgets", "electronics-gadgets"],
  "new-launch": ["new-launch", "new-launches"],
};

export function normalizeCategorySlug(raw?: string | null): string {
  const slug = slugifyCategory(String(raw || "").replace(/^\/+/, ""));
  if (!slug) return "";
  for (const [canonical, aliases] of Object.entries(CATEGORY_ALIAS_GROUPS)) {
    if (canonical === slug || aliases.includes(slug)) {
      return canonical;
    }
  }
  return slug;
}

export function categoriesMatch(
  a?: string | null,
  b?: string | null
): boolean {
  const normA = normalizeCategorySlug(a);
  const normB = normalizeCategorySlug(b);
  return Boolean(normA && normB && normA === normB);
}

export function getCategoryQueryAliases(raw?: string | null): string[] {
  const clean = String(raw || "").trim().replace(/^\/+/, "");
  const slug = slugifyCategory(clean);
  const canonical = normalizeCategorySlug(slug);
  const group = CATEGORY_ALIAS_GROUPS[canonical] || (canonical ? [canonical] : []);
  const values = new Set<string>();
  for (const v of [clean, slug, canonical, ...group]) {
    if (v) {
      values.add(v);
      // Include Title Case variants for legacy/manual entries
      const titled = v
        .replace(/[-_]+/g, " ")
        .replace(/\b\w/g, (m) => m.toUpperCase());
      values.add(titled);
    }
  }
  // Firestore `in` queries allow up to 30 comparison values
  return Array.from(values).slice(0, 30);
}
