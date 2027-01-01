/// <reference types="vitest/config" />
// Configuration de Vite (l'outil qui construit l'application)
// et de la PWA (l'application installable sur le téléphone).
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

// Empreinte du fichier des notifications : quand il change, son adresse change aussi,
// et les téléphones prennent forcément la nouvelle version (pas d'ancienne copie en cache).
const versionNotifications = createHash('sha256').update(readFileSync('public/sw-notifications.js')).digest('hex').slice(0, 10)

// Adresse et clé PUBLIQUE de la base pour worker/index.ts (aperçu des liens partagés).
// Ce sont les mêmes valeurs que dans l'application : rien de secret.
function configApercu(mode: string): Plugin {
  return {
    name: 'config-apercu',
    apply: 'build',
    generateBundle() {
      const env = loadEnv(mode, process.cwd(), 'VITE_')
      this.emitFile({
        type: 'asset', fileName: 'apercu.json',
        source: JSON.stringify({ url: env.VITE_SUPABASE_URL, cle: env.VITE_SUPABASE_ANON_KEY }),
      })
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    configApercu(mode),
    VitePWA({
      registerType: 'autoUpdate', // l'application se met à jour toute seule
      includeAssets: ['logo.jpg', 'apple-touch-icon.png'],
      manifest: {
        name: 'La Boule du St Joseph',
        short_name: 'LBDSJ',
        description: 'Club de boule lyonnaise de Mauves : calendriers, inscriptions aux concours, 12 Heures Boulistes',
        lang: 'fr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#FFFFFF',
        theme_color: '#7B2D8E',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        // Réception des notifications (voir public/sw-notifications.js)
        importScripts: [`sw-notifications.js?v=${versionNotifications}`],
        globPatterns: ['**/*.{js,css,html,png,jpg,svg,webmanifest}'],
        // Lecteur PDF (Documents) : chargé seulement à l'ouverture d'un document, pas gardé d'avance.
        // Image des liens partagés : pour WhatsApp et Facebook seulement.
        globIgnores: ['**/pdf-*.js', '**/pdf.worker*', '**/partage.jpg'],
        runtimeCaching: [
          {
            // Lectures publiques (événements, types, page 12 Heures, archives, actualité, mur) :
            // on essaie le réseau, sinon on montre la dernière version gardée en mémoire.
            // (Effacé à la déconnexion : le calendrier peut contenir des événements Club réservés.)
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/rest/v1/events') ||
              url.pathname.startsWith('/rest/v1/event_types') ||
              url.pathname.startsWith('/rest/v1/twelve_hours_page') ||
              url.pathname.startsWith('/rest/v1/archives') ||
              url.pathname.startsWith('/rest/v1/actualite') ||
              url.pathname.startsWith('/rest/v1/journal') ||
              url.pathname.startsWith('/rest/v1/mur_photos'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'donnees-publiques',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 60 },
            },
          },
          {
            // Mes inscriptions, mes réponses présent / absent, documents, programmes et tirages déjà
            // ouverts : consultables hors connexion sur MON téléphone. Ce cache est effacé à la déconnexion.
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/rest/v1/registrations') ||
              url.pathname.startsWith('/rest/v1/registration_players') ||
              url.pathname.startsWith('/rest/v1/presences') ||
              url.pathname.startsWith('/rest/v1/documents') ||
              url.pathname.startsWith('/storage/v1/object/concours/') ||
              url.pathname.startsWith('/storage/v1/object/documents/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'donnees-membre',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
          {
            // Photos des archives déjà vues : gardées sur le téléphone (lecture rapide, hors connexion).
            urlPattern: ({ url }) => url.pathname.startsWith('/storage/v1/object/public/archives/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'archives-photos',
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Photos du mur déjà vues : gardées sur le téléphone.
            urlPattern: ({ url }) => url.pathname.startsWith('/storage/v1/object/public/mur/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'mur-photos',
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Affiche du 12 Heures
            urlPattern: ({ url }) => url.pathname.startsWith('/storage/v1/object/public/'),
            handler: 'CacheFirst',
            options: { cacheName: 'images', expiration: { maxEntries: 20 } },
          },
        ],
      },
    }),
  ],
  build: {
    // Code compris aussi par les navigateurs un peu anciens (Samsung Internet pas à jour,
    // Firefox, Edge, anciens iPhone), et pas seulement par les toutes dernières versions.
    target: ['es2020', 'chrome87', 'edge88', 'firefox78', 'safari14'],
    rolldownOptions: {
      output: {
        // Bibliothèques à part : elles changent rarement, donc une mise à jour de l'application
        // ne fait retélécharger que le code du club (plus léger).
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
}))
