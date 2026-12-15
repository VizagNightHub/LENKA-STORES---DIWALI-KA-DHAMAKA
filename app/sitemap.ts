import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://lenka-stores-diwali-ka-dhamaka.vercel.app";
  const routes = [
    "",
    "/shop",
    "/fashion-wear",
    "/electronics",
    "/diwali-ka-dhamaka",
    "/new-launch",
    "/about",
    "/contact",
    "/track-order",
    "/privacy",
    "/terms",
    "/brands/lenka-stores",
    "/brands/lenka-ventures",
    "/brands/lenka-design-studios",
    "/brands/lenka-capital",
    "/brands/lenka-ascend",
  ];

  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: route === "" || route === "/shop" ? "daily" : "weekly",
    priority: route === "" ? 1 : route === "/shop" ? 0.9 : 0.8,
  }));
}
