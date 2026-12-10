import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/privacy", "/terms"].map((p) => ({ url: `${SITE_URL}${p}`, changeFrequency: "monthly", priority: p ? 0.3 : 1 }));
}
