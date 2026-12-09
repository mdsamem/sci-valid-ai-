import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Netlify pone NETLIFY=true durante el build. Se fija aquí porque las
  // variables de netlify.toml no llegan a las funciones en ejecución.
  env: { SCIVALID_PLATFORM: process.env.NETLIFY === "true" ? "netlify" : "node" },
  serverExternalPackages: ["@prisma/client", "pdfjs-dist"],
  experimental: {
    // Server actions de subida: el límite real se valida en el servidor (MAX_PDF_SIZE_MB).
    serverActions: { bodySizeLimit: "26mb" },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
