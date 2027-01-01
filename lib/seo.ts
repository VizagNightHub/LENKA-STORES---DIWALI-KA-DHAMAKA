import { isFireworksCategory, isFireworksProduct } from "@/lib/storeGuards";

export const SITE_URL = "https://lenka-stores-diwali-ka-dhamaka.vercel.app";
const FIRESTORE_PROJECT_ID = "lenka-store-diwali";
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${FIRESTORE_PROJECT_ID}/databases/(default)/documents`;
const FETCH_TIMEOUT_MS = 4500;

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

interface FirestoreDoc {
  name?: string;
  fields?: Record<string, FirestoreValue>;
  updateTime?: string;
}

export interface SeoProductData {
  id: string;
  name: string;
  tagline?: string;
  description?: string;
  category: string;
  subcategory?: string;
  brand?: string;
  sku?: string;
  price: number;
  mrp: number;
  images: string[];
  active: boolean;
  hidden: boolean;
  inStock: boolean;
  updatedAt?: string;
}

function fromFsValue(val?: FirestoreValue): unknown {
  if (!val) return undefined;
  if (val.stringValue !== undefined) return val.stringValue;
  if (val.booleanValue !== undefined) return val.booleanValue;
  if (val.doubleValue !== undefined) return val.doubleValue;
  if (val.integerValue !== undefined) return Number(val.integerValue);
  if (val.arrayValue?.values) {
    return val.arrayValue.values.map((v) => fromFsValue(v));
  }
  if (val.mapValue?.fields) {
    const obj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields)) {
      obj[k] = fromFsValue(v);
    }
    return obj;
  }
  return undefined;
}

function mapFirestoreDocToSeoProduct(doc: FirestoreDoc): SeoProductData | null {
  if (!doc.name || !doc.fields) return null;
  const id = doc.name.split("/").pop() || "";
  if (!id) return null;

  const raw: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields)) {
    raw[k] = fromFsValue(v);
  }

  const name = String(raw.name || raw.title || "").trim();
  if (!name) return null;

  const price = Number(raw.salePrice ?? raw.price ?? 0);
  const mrp = Number(raw.comparePrice ?? raw.mrp ?? 0);

  const rawImages = Array.isArray(raw.images)
    ? raw.images.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
    : typeof raw.image === "string" && raw.image.trim()
      ? [raw.image.trim()]
      : [];

  // Only keep publicly fetchable absolute or site-relative URLs (skip inline data URIs)
  const images = rawImages
    .filter((u) => !u.startsWith("data:"))
    .map((u) => (u.startsWith("http") ? u : `${SITE_URL}${u.startsWith("/") ? "" : "/"}${u}`));

  const variants = Array.isArray(raw.variants)
    ? (raw.variants as { stock?: unknown }[])
    : [];
  const inStock =
    variants.length > 0
      ? variants.some((v) => Number(v?.stock ?? 0) > 0)
      : raw.stock !== undefined
        ? Number(raw.stock) > 0
        : true;

  return {
    id,
    name,
    tagline:
      typeof raw.tagline === "string"
        ? raw.tagline.trim()
        : typeof raw.subtitle === "string"
          ? raw.subtitle.trim()
          : undefined,
    description:
      typeof raw.description === "string" ? raw.description.trim() : undefined,
    category: String(raw.category || "").trim(),
    subcategory:
      typeof raw.subcategory === "string" ? raw.subcategory.trim() : undefined,
    brand: typeof raw.brand === "string" ? raw.brand.trim() : undefined,
    sku: typeof raw.sku === "string" ? raw.sku.trim() : undefined,
    price: Number.isFinite(price) ? price : 0,
    mrp: Number.isFinite(mrp) ? mrp : 0,
    images,
    active: raw.active !== false,
    hidden: raw.hidden === true,
    inStock,
    updatedAt: doc.updateTime,
  };
}

async function fetchJsonWithTimeout(url: string): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSeoProductById(
  id: string
): Promise<SeoProductData | null> {
  if (!id) return null;
  const data = (await fetchJsonWithTimeout(
    `${FIRESTORE_BASE}/products/${encodeURIComponent(id)}`
  )) as FirestoreDoc | null;
  if (!data) return null;
  return mapFirestoreDocToSeoProduct(data);
}

export async function fetchDisabledCategorySlugs(): Promise<Set<string>> {
  const disabled = new Set<string>();
  const data = (await fetchJsonWithTimeout(
    `${FIRESTORE_BASE}/stats/categories`
  )) as FirestoreDoc | null;
  const items = fromFsValue(data?.fields?.items) as
    | Record<string, { slug?: string; active?: boolean }>
    | undefined;
  if (items && typeof items === "object") {
    for (const [key, row] of Object.entries(items)) {
      if (row && row.active === false) {
        disabled.add((row.slug || key).replace(/^\/+/, ""));
      }
    }
  }
  return disabled;
}

export async function fetchActiveSeoProducts(): Promise<SeoProductData[]> {
  const disabledCats = await fetchDisabledCategorySlugs();
  const data = (await fetchJsonWithTimeout(
    `${FIRESTORE_BASE}/products?pageSize=300`
  )) as { documents?: FirestoreDoc[] } | null;

  if (!Array.isArray(data?.documents)) return [];

  const list: SeoProductData[] = [];
  for (const doc of data.documents) {
    const p = mapFirestoreDocToSeoProduct(doc);
    if (!p) continue;
    if (!p.active || p.hidden) continue;
    if (isFireworksProduct(p) || isFireworksCategory(p.category)) continue;
    if (disabledCats.has(p.category)) continue;
    list.push(p);
  }
  return list;
}
