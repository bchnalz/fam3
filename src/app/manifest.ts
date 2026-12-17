import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "fam3 · Pohon Keluarga",
    short_name: "fam3",
    description: "Pohon keluarga yang bisa disambungkan dengan keluarga lain, mudah dipakai semua umur.",
    lang: "id",
    dir: "ltr",
    start_url: "/pohon",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1d5b45",
    categories: ["lifestyle", "social"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
    shortcuts: [
      { name: "Tambah anggota", short_name: "Tambah", url: "/tambah", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Sambungkan pohon", short_name: "Sambung", url: "/sambung", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
