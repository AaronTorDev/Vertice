import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  let localCfg: Record<string, string> = {};
  const localConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(localConfigPath)) {
    try {
      localCfg = JSON.parse(fs.readFileSync(localConfigPath, 'utf-8')) as Record<string, string>;
    } catch {
      // Ignore malformed local fallback file
    }
  }

  const pick = (...keys: string[]): string | undefined => {
    for (const key of keys) {
      const raw = env[key] || process.env[key];
      if (!raw) continue;
      const cleaned = raw.trim().replace(/^['"]|['"]$/g, '').trim();
      if (cleaned) return cleaned;
    }
    return undefined;
  };

  const resolved: Record<string, string | undefined> = {
    VITE_FIREBASE_API_KEY: pick('VITE_FIREBASE_API_KEY', 'FIREBASE_API_KEY') || localCfg.apiKey,
    VITE_FIREBASE_AUTH_DOMAIN:
      pick('VITE_FIREBASE_AUTH_DOMAIN', 'FIREBASE_AUTH_DOMAIN') || localCfg.authDomain,
    VITE_FIREBASE_PROJECT_ID:
      pick('VITE_FIREBASE_PROJECT_ID', 'FIREBASE_PROJECT_ID') || localCfg.projectId,
    VITE_FIREBASE_STORAGE_BUCKET:
      pick('VITE_FIREBASE_STORAGE_BUCKET', 'FIREBASE_STORAGE_BUCKET') || localCfg.storageBucket,
    VITE_FIREBASE_MESSAGING_SENDER_ID:
      pick('VITE_FIREBASE_MESSAGING_SENDER_ID', 'FIREBASE_MESSAGING_SENDER_ID') ||
      localCfg.messagingSenderId,
    VITE_FIREBASE_APP_ID: pick('VITE_FIREBASE_APP_ID', 'FIREBASE_APP_ID') || localCfg.appId,
    VITE_FIREBASE_DATABASE_ID:
      pick(
        'VITE_FIREBASE_DATABASE_ID',
        'FIREBASE_DATABASE_ID',
        'VITE_FIREBASE_FIRESTORE_DATABASE_ID',
        'FIREBASE_FIRESTORE_DATABASE_ID'
      ) || localCfg.firestoreDatabaseId,
  };

  const firebaseDefines: Record<string, string> = {};
  for (const [key, value] of Object.entries(resolved)) {
    if (value) {
      firebaseDefines[`import.meta.env.${key}`] = JSON.stringify(value);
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
