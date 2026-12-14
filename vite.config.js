import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';

const ENV_PREFIXES = ['YOUTUBE_', 'SPOTIFY_'];

/** Parse YOUTUBE_* and SPOTIFY_* lines from .env files so edits apply immediately without restarting Vite. */
function readServerEnvFromDisk(root) {
  const out = {};
  for (const name of ['.env', '.env.local']) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) continue;
    const raw = fs.readFileSync(file, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq < 1) continue;
      const key = trimmed.slice(0, eq).trim();
      if (!ENV_PREFIXES.some((p) => key.startsWith(p))) continue;
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      out[key] = val;
    }
  }
  return out;
}

/**
 * Runs Vercel serverless routes (`/api/youtube-search`, `/api/spotify-token`) locally
 * during `npm run dev` while keeping `api/*.js` intact for Vercel production.
 */
function vercelApiDevMiddleware(mode) {
  return {
    name: 'envy-vercel-api-dev',
    configureServer(server) {
      const root = process.cwd();
      const initial = {
        ...loadEnv(mode, root, 'YOUTUBE_'),
        ...loadEnv(mode, root, 'SPOTIFY_'),
      };
      const syncEnv = () => {
        const merged = { ...initial, ...readServerEnvFromDisk(root) };
        for (const [k, v] of Object.entries(merged)) {
          if (v !== undefined) process.env[k] = v;
        }
      };
      syncEnv();

      const mountRoute = (routePath, modulePath) => {
        server.middlewares.use(routePath, async (req, res) => {
          syncEnv();
          const shim = {
            status(code) {
              res.statusCode = code;
              return shim;
            },
            setHeader: (k, val) => res.setHeader(k, val),
            json(body) {
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(body));
              return shim;
            },
          };

          try {
            const mod = await server.ssrLoadModule(modulePath);
            await mod.default(req, shim);
          } catch (err) {
            console.error(`[envy] Local ${routePath} error:`, err);
            if (!res.writableEnded) {
              shim.status(500).json({ error: 'dev_middleware_error', message: err.message });
            }
          }
        });
      };

      mountRoute('/api/top-id', '/api/top-id.js');
      mountRoute('/api/youtube-search', '/api/youtube-search.js');
      mountRoute('/api/spotify-token', '/api/spotify-token.js');
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [vercelApiDevMiddleware(mode)],
  server: {
    port: 5173,
    proxy: {
      // Same-origin demo audio so the Web Audio AnalyserNode can read it (mirrors vercel.json rewrite).
      '/demo-audio': {
        target: 'https://www.soundhelix.com',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/demo-audio/, '/examples/mp3'),
      },
    },
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: { manualChunks: { p5: ['p5'] } },
    },
  },
}));
