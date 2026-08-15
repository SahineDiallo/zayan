/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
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
    ],
    // Optionnel: domaine pour l'optimisation des images
    domains: ['zayan-sn.com', 'www.zayan-sn.com'],
  },
  // Configuration de l'URL de base pour les assets
  assetPrefix: process.env.NODE_ENV === 'production' ? 'https://zayan-sn.com' : '',
  
  // Autres configurations utiles pour la production
  swcMinify: true, // Minification plus rapide
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production', // Supprime les console.log en production
  },
}

module.exports = nextConfig