/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

/**
 * Configuración de Vite (desarrollo, build y pruebas con Vitest).
 *
 * El navegador siempre llama a `/api/...` en el mismo dominio de la web, nunca a la
 * API directo. Así la cookie de sesión queda en el dominio del front y la CSP no
 * tiene que abrirle la puerta a otro dominio. Aquí lo resolvemos en local; en Vercel
 * lo hace `vercel.json` y en Docker lo hace nginx. Los tres hacen lo mismo.
 */
export default defineConfig(({ mode }) => {
  // API_URL no lleva prefijo VITE_, así que nunca termina dentro del bundle del navegador.
  const env = loadEnv(mode, process.cwd(), '');
  const apiUrl = env.API_URL || 'http://localhost:3001';

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    // shared viene en CommonJS y está enlazado en el monorepo; sin esto Vite no lo convierte en dev
    optimizeDeps: { include: ['@nexoedu/shared'] },
    server: {
      port: 3000,
      proxy: {
        // /api/health -> http://localhost:3001/health (la API no usa prefijo).
        '/api': {
          target: apiUrl,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
    test: {
      // jsdom simula el navegador para poder montar componentes de React en las pruebas.
      environment: 'jsdom',
    },
  };
});
