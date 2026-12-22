/**
 * Configuración de Vitest para la API (`pnpm --filter api test`).
 *
 * ¿Por qué Vitest y no Jest? NestJS 12 se publica solo como ESM y Jest, en
 * Node 22, no puede cargarlo: cualquier prueba que importe algo de @nestjs
 * fallaba. Vitest entiende ESM sin trucos y además es el mismo de la web.
 *
 * El plugin de SWC está porque esbuild (el compilador que trae Vitest) no emite
 * la metadata de los decoradores, y la inyección de dependencias de Nest la
 * necesita. Es la configuración que recomienda la documentación de Nest.
 */
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    // Desde la raíz de la API para recoger también las reglas del seed demo.
    include: ['src/**/*.spec.ts', 'prisma/seed/**/*.spec.ts'],
    environment: 'node',
  },
});
