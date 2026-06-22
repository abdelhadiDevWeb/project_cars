import path from "node:path";
import { fileURLToPath } from "node:url";

const clientDir = path.dirname(fileURLToPath(import.meta.url));

function normalizeBackendUrl(url) {
  const trimmed = url.endsWith("/") ? url.slice(0, -1) : url;
  if (/^https:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(trimmed)) {
    return trimmed.replace(/^https:/i, "http:");
  }
  return trimmed;
}

const nextConfig = {
  output: "standalone",
  turbopack: {
    root: clientDir,
  },
  webpack: (config, { dev }) => {
    if (dev) {
      config.cache = {
        type: "filesystem",
        compression: false,
        maxMemoryGenerations: 1,
      };
    }
    return config;
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'api.carsure.dz',
        pathname: '/uploads/**',
      },
      
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '7000',
        pathname: '/uploads/**',
      },
      {
        protocol: 'https',
        hostname: 'server-bun.onrender.com',
        pathname: '/uploads/**',
      },
    ],
  },
  async rewrites() {
    const backend = normalizeBackendUrl(
      process.env.BACKEND_URL ||
      process.env.NEXT_PUBLIC_BACKEND_URL ||
      "http://localhost:7000"
    );
    return [
      {
        source: "/favicon.ico",
        destination: "/favicon-32.png",
      },
      {
        source: "/api/:path*",
        destination: `${backend}/api/:path*`,
      },
      {
        source: "/uploads/:path*",
        destination: `${backend}/uploads/:path*`,
      },
    ];
  },
};

export default nextConfig;