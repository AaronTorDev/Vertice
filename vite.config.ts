import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  const firebaseDefines: Record<string, string> = {};

  if (!env.VITE_FIREBASE_API_KEY) {
    const localConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(localConfigPath)) {
      try {
        const cfg = JSON.parse(fs.readFileSync(localConfigPath, 'utf-8')) as Record<string, string>;
        const mapping: Record<string, string | undefined> = {
          VITE_FIREBASE_API_KEY: cfg.apiKey,
          VITE_FIREBASE_AUTH_DOMAIN: cfg.authDomain,
          VITE_FIREBASE_PROJECT_ID: cfg.projectId,
          VITE_FIREBASE_STORAGE_BUCKET: cfg.storageBucket,
          VITE_FIREBASE_MESSAGING_SENDER_ID: cfg.messagingSenderId,
          VITE_FIREBASE_APP_ID: cfg.appId,
          VITE_FIREBASE_DATABASE_ID: cfg.firestoreDatabaseId,
        };
        for (const [key, value] of Object.entries(mapping)) {
          if (value) {
            firebaseDefines[`import.meta.env.${key}`] = JSON.stringify(value);
          }
        }
      } catch {
        // Ignore malformed local fallback file
      }
    }
  }

  return {
    define: firebaseDefines,
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
