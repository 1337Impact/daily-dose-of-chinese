export const SITE_NAME = "Daily Dose of Chinese";
export const GITHUB_REPO = process.env.NEXT_PUBLIC_GITHUB_REPO ?? "1337Impact/daily-dose-of-chinese";
export const GITHUB_URL = `https://github.com/${GITHUB_REPO}`;

/** Where the site lives, for the Google redirect URI, canonical links and the sitemap. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

export const LEGAL_UPDATED = "December 10, 2026";
