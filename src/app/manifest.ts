import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Daily Dose of Chinese",
    short_name: "Daily Dose",
    description: "Ten Mandarin words a day, said out loud.",
    start_url: "/app",
    display: "standalone",
    background_color: "#f7f4ee",
    theme_color: "#c8402c",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
