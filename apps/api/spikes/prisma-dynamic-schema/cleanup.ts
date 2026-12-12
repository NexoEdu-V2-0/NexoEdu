/**
 * Borra los schemas de prueba del spike. Obligatorio al terminar en Supabase.
 *
 * Los nombres son constantes de este archivo (no vienen de afuera), por eso
 * se pueden escribir tal cual en el SQL.
 *
 * Uso: SPIKE_DIRECT_URL=... pnpm exec tsx spikes/prisma-dynamic-schema/cleanup.ts
 */
import { createCoreClient, requireEnv } from './lib';

async function main(): Promise<void> {
  const core = createCoreClient(requireEnv('SPIKE_DIRECT_URL'));
  try {
    await core.$executeRaw`DROP SCHEMA IF EXISTS "tenant_spike_alpha" CASCADE`;
    await core.$executeRaw`DROP SCHEMA IF EXISTS "tenant_spike_beta" CASCADE`;
    console.log('Schemas tenant_spike_alpha y tenant_spike_beta borrados.');
  } finally {
    await core.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
