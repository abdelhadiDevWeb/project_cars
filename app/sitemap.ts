import type { MetadataRoute } from "next";
import { SITE_URL, fetchApi } from "../lib/seo";

export const revalidate = 3600;

type CarList = { cars?: Array<{ _id?: string; id?: string; updatedAt?: string }> };
type WorkshopList = { workshops?: Array<{ _id?: string; id?: string; updatedAt?: string }> };

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const staticPages: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1, lastModified: now },
    { url: `${SITE_URL}/ateliers`, changeFrequency: "weekly", priority: 0.8, lastModified: now },
    { url: `${SITE_URL}/vendeurs-certifies`, changeFrequency: "weekly", priority: 0.7, lastModified: now },
    { url: `${SITE_URL}/faq`, changeFrequency: "monthly", priority: 0.4, lastModified: now },
    { url: `${SITE_URL}/aide`, changeFrequency: "monthly", priority: 0.4, lastModified: now },
    { url: `${SITE_URL}/contact`, changeFrequency: "monthly", priority: 0.4, lastModified: now },
  ];

  const [cars, workshops] = await Promise.all([
    fetchApi<CarList>("/api/car/active?limit=50", 3600),
    fetchApi<WorkshopList>("/api/workshop/active", 3600),
  ]);

  const carPages: MetadataRoute.Sitemap = (cars?.cars ?? [])
    .filter((c) => c._id || c.id)
    .map((c) => ({
      url: `${SITE_URL}/cars/${c._id || c.id}`,
      changeFrequency: "daily" as const,
      priority: 0.9,
      lastModified: c.updatedAt ? new Date(c.updatedAt) : now,
    }));

  const workshopPages: MetadataRoute.Sitemap = (workshops?.workshops ?? [])
    .map((w) => w._id || w.id)
    .filter(Boolean)
    .map((id) => ({ url: `${SITE_URL}/workshops/${id}`, changeFrequency: "weekly" as const, priority: 0.6, lastModified: now }));

  return [...staticPages, ...carPages, ...workshopPages];
}
