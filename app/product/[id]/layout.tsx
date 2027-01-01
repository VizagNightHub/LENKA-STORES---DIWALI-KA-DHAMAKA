import type { Metadata } from "next";
import { fetchSeoProductById, SITE_URL } from "@/lib/seo";
import { FIREWORKS_BOOKING_ENABLED, isFireworksProduct } from "@/lib/storeGuards";

interface ProductLayoutProps {
  children: React.ReactNode;
  params: { id: string };
}

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  const id = decodeURIComponent(params.id || "");
  const product = await fetchSeoProductById(id);

  if (!product) {
    return {
      title: "Product",
      description: "View product details on LENKA STORES.",
      alternates: {
        canonical: `/product/${encodeURIComponent(id)}`,
      },
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const blocked = !FIREWORKS_BOOKING_ENABLED && isFireworksProduct(product);
  const hidden = !product.active || product.hidden;
  const description = (
    product.description ||
    product.tagline ||
    `View ${product.name} on LENKA STORES.`
  ).slice(0, 160);

  return {
    title: blocked ? `${product.name} (Unavailable)` : product.name,
    description,
    alternates: {
      canonical: `/product/${encodeURIComponent(product.id)}`,
    },
    ...(blocked || hidden ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      title: product.name,
      description,
      url: `${SITE_URL}/product/${encodeURIComponent(product.id)}`,
      type: "website",
      ...(product.images.length > 0
        ? { images: [{ url: product.images[0], alt: product.name }] }
        : {}),
    },
  };
}

export default async function ProductLayout({
  children,
  params,
}: ProductLayoutProps) {
  const id = decodeURIComponent(params.id || "");
  const product = await fetchSeoProductById(id);

  let productJsonLd: Record<string, unknown> | null = null;
  if (
    product &&
    product.active &&
    !product.hidden &&
    (FIREWORKS_BOOKING_ENABLED || !isFireworksProduct(product)) &&
    product.price > 0
  ) {
    productJsonLd = {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      url: `${SITE_URL}/product/${encodeURIComponent(product.id)}`,
      ...(product.description || product.tagline
        ? { description: product.description || product.tagline }
        : {}),
      ...(product.images.length > 0 ? { image: product.images } : {}),
      ...(product.sku ? { sku: product.sku } : {}),
      ...(product.category ? { category: product.category } : {}),
      ...(product.brand
        ? { brand: { "@type": "Brand", name: product.brand } }
        : {}),
      offers: {
        "@type": "Offer",
        url: `${SITE_URL}/product/${encodeURIComponent(product.id)}`,
        priceCurrency: "INR",
        price: product.price.toFixed(2),
        availability: product.inStock
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
        seller: {
          "@type": "Organization",
          name: "LENKA STORES",
        },
      },
    };
  }

  return (
    <>
      {productJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
        />
      )}
      {children}
    </>
  );
}
