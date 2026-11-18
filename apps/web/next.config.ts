import type { NextConfig } from "next";

// Proxy opcional da API pelo próprio domínio da web: /api/* → API.
// Com ele, o navegador só conversa com o domínio da web e o cookie de sessão
// vira "do mesmo site" — navegadores que bloqueiam cookies entre sites
// (Safari e todo navegador no iPhone) passam a funcionar.
// Ativar (Vercel): API_PROXY_TARGET=https://sua-api.onrender.com e
// NEXT_PUBLIC_API_URL=/api. Sem API_PROXY_TARGET, nada muda.
const proxyTarget = process.env.API_PROXY_TARGET?.replace(/\/$/, "");

const nextConfig: NextConfig = {
  reactCompiler: true,
  async rewrites() {
    return proxyTarget
      ? [{ source: "/api/:path*", destination: `${proxyTarget}/:path*` }]
      : [];
  },
};

export default nextConfig;
