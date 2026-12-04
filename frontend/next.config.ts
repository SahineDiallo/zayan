import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    // Next's image optimizer refuses to fetch from private/loopback IPs
    // (127.0.0.1/localhost) as an SSRF guard, independent of remotePatterns.
    // The local Django dev backend serves media from exactly such a host, so
    // optimization is skipped in dev; production images come from the public
    // zayan-sn.com domain and go through the normal optimizer.
    unoptimized: process.env.NODE_ENV !== 'production',
    remotePatterns: [
      // Développement local
      {
        protocol: 'http',
        hostname: '127.0.0.1',
        port: '8000',
        pathname: '/**',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '8000',
        pathname: '/**',
      },
      // Production - HTTP (si nécessaire)
      {
        protocol: 'http',
        hostname: 'zayan-sn.com',
        pathname: '/**',
      },
      {
        protocol: 'http',
        hostname: 'www.zayan-sn.com',
        pathname: '/**',
      },
      // Production - HTTPS (recommandé)
      {
        protocol: 'https',
        hostname: 'zayan-sn.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'www.zayan-sn.com',
        pathname: '/**',
      },
      // Patterns spécifiques pour media et static
      {
        protocol: 'https',
        hostname: 'zayan-sn.com',
        port: '',
        pathname: '/media/**',
      },
      {
        protocol: 'https',
        hostname: 'zayan-sn.com',
        port: '',
        pathname: '/static/**',
      },
      // Object storage (Contabo) — product/vendor images now live here, not
      // under /media/ on zayan-sn.com, since the infra migration moved media
      // off local disk.
      {
        protocol: 'https',
        hostname: 'usc1.contabostorage.com',
        pathname: '/**',
      },
    ],
  },
  // Configuration de l'URL de base pour les assets
  assetPrefix: process.env.NODE_ENV === 'production' ? 'https://zayan-sn.com' : '',

  compiler: {
    removeConsole: process.env.NODE_ENV === 'production', // Supprime les console.log en production
  },
};

export default nextConfig;