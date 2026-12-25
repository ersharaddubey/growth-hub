import type { MetadataRoute } from "next";
import { getSettings } from "@/lib/settings";
import { absoluteUrl } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const settings = await getSettings();
  return [{ url: absoluteUrl(settings, "/"), changeFrequency: "weekly", priority: 1 }];
}
