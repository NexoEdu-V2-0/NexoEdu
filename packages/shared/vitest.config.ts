/** Configuración de Vitest para @nexoedu/shared (`pnpm --filter @nexoedu/shared test`). */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    root: './src',
    include: ['**/*.spec.ts'],
    environment: 'node',
  },
});
