/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  async rewrites() {
    const backend = (
      process.env.API_BACKEND_URL || "https://api.granula.online/api/v1"
    ).replace(/\/+$/, "");
    return [{ source: "/api/v1/:path*", destination: `${backend}/:path*/` }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
