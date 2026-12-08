import path from 'node:path';
import type { NextConfig } from 'next';

/**
 * Configuración de Next.js.
 *
 * `output: 'standalone'` genera un servidor Node autónomo para correr la web en
 * Docker (servidores de la Alcaldía). Vercel lo ignora y despliega a su manera,
 * así que sirve para ambos sin cambiar código.
 */
const nextConfig: NextConfig = {
  output: 'standalone',
  // En un monorepo, Next debe rastrear archivos desde la raíz del repo.
  outputFileTracingRoot: path.join(__dirname, '../../'),
};

export default nextConfig;
