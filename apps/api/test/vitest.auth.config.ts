import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// TODO(T1.9): mover esta suite al runner e2e compartido cuando esté disponible.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: { include: ['test/auth.e2e-spec.ts'], fileParallelism: false },
});
