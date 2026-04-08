/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "assets.parqet.com"
      },
      {
        protocol: "https",
        hostname: "s3-symbol-logo.tradingview.com"
      },
      {
        protocol: "https",
        hostname: "storage.googleapis.com"
      },
      {
        protocol: "https",
        hostname: "financialmodelingprep.com"
      },
      {
        protocol: "https",
        hostname: "logo.clearbit.com"
      },
      {
        protocol: "https",
        hostname: "www.google.com"
      },
      {
        protocol: "https",
        hostname: "icons.duckduckgo.com"
      }
    ]
  }
};

export default nextConfig;
