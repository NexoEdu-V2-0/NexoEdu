import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['test/**/*.e2e-spec.ts'],
    fileParallelism: false,
    // Sin esto cada petición de prueba llenaría la salida de logs. logs.e2e-spec.ts lo cambia.
    env: { LOG_LEVEL: 'silent' },
  },
});
