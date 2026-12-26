import type { MetadataRoute } from "next";
import { getProducts } from "@/lib/products";
import { getSiteSettings } from "@/lib/settings";
import { siteConfig } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, settings] = await Promise.all([
    getProducts({}),
    getSiteSettings(),
  ]);
  const now = new Date();
  const staticPaths = [
    "",
    "/collection",
    ...(settings.showLensesTab ? ["/lenses"] : []),
    ...(settings.showGalleryTab ? ["/gallery"] : []),
    ...(settings.showMedicinesTab ? ["/medicines"] : []),
    "/track",
    "/about",
  ];
  const staticPages = staticPaths.map((path) => ({
    url: siteConfig.url + path,
    lastModified: now,
  }));
  const productPages = products.map((p) => ({
    url: siteConfig.url + "/collection/" + p.slug,
    lastModified: now,
  }));
  return [...staticPages, ...productPages];
}

