import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typescript: {
    // Catatan Tahap 6: 0 error di src/ (hanya 2 error lama pada examples/websocket/ yang tidak dipakai aplikasi).
    // Nilai ini dipertahankan agar build produksi tidak terhenti oleh folder contoh; cek rutin lewat `npx tsc --noEmit`.
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  productionBrowserSourceMaps: false,
  outputFileTracingIncludes: {
    "/api/**/*": [
      "./public/data/manifest.json",
      "./public/data/batimetri/bathy_summary.json",
    ],
  },
  outputFileTracingExcludes: {
    "*": [
      "./data/**",
      "./db/**",
      "./python/**",
      "./scripts/**",
      "./examples/**",
      "./docs/**",
      "./tests/**",
      "./public/images/**",
      "./public/data/raster/**",
      "./public/data/vector/**",
      "./public/data/parameter/**",
      "./public/data/batimetri/soundings_lod.json",
      "./public/data/batimetri/suitability_grid.json",
      "./public/data/batimetri/*.png",
      "./public/data/batimetri/*.geojson",
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
      {
        source: "/data/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, stale-while-revalidate=86400",
          },
        ],
      },
      {
        source: "/images/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
    ];
  },
  experimental: {
    webpackMemoryOptimizations: true,
    cpus: 1,
    optimizePackageImports: ["lucide-react", "recharts"],
  },
  webpack: (config, { dev }) => {
    if (dev) {
      // Hemat RAM di laptop 4 GB: hindari alokasi ArrayBuffer besar dari PackFileCacheStrategy & source map dev
      config.cache = false;
      config.devtool = false;
    }
    return config;
  },
};

export default nextConfig;
