/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // pg-boss é server-only; não deve ser empacotado pelo bundler.
  serverExternalPackages: ["pg-boss"],
};

export default nextConfig;
