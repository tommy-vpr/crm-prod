/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@cultivated-crm/db", "@cultivated-crm/shared"],
  serverExternalPackages: ["bcryptjs", "@prisma/client", ".prisma/client"], // ← add this
  experimental: {
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
};

module.exports = nextConfig;
