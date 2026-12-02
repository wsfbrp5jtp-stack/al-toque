/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // La app se publica como sitio estático (Cloudflare Pages): los datos se leen
  // desde Supabase en el navegador.
  output: "export",
  images: { unoptimized: true },
};

export default nextConfig;
