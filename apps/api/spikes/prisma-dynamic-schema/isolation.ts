/**
 * Prueba 1 (aislamiento): con el MISMO cliente generado, instanciado una vez
 * por schema, cada colegio solo ve lo suyo y el cliente de public no ve nada.
 *
 * Requiere haber corrido migrate.ts antes.
 * Uso: SPIKE_DATABASE_URL=... pnpm exec tsx spikes/prisma-dynamic-schema/isolation.ts
 */
import { check, createCoreClient, createTenantClient, requireEnv } from './lib';

async function main(): Promise<void> {
  const url = requireEnv('SPIKE_DATABASE_URL');
  const alpha = createTenantClient(url, 'tenant_spike_alpha');
  const beta = createTenantClient(url, 'tenant_spike_beta');
  const core = createCoreClient(url);

  try {
    // Empezamos limpios para que la prueba se pueda repetir.
    await alpha.student.deleteMany();
    await beta.student.deleteMany();

    await alpha.student.create({ data: { name: 'Ana (alpha)' } });
    await beta.student.create({ data: { name: 'Beto (beta)' } });

    const alphaNames = (await alpha.student.findMany()).map((s) => s.name);
    const betaNames = (await beta.student.findMany()).map((s) => s.name);
    check('alpha solo ve a Ana', alphaNames.join() === 'Ana (alpha)', alphaNames.join());
    check('beta solo ve a Beto', betaNames.join() === 'Beto (beta)', betaNames.join());

    // El cliente de Core no tiene schema: Prisma usa public, donde no existe
    // students. Lo esperado es un error de tabla inexistente, no datos.
    try {
      const leaked = await core.student.findMany();
      check('el cliente de public no ve estudiantes', false, `devolvió ${leaked.length}`);
    } catch (error: unknown) {
      const code = (error as { code?: string }).code;
      check('el cliente de public no ve estudiantes', true, `error ${code ?? 'sin código'}`);
    }
  } finally {
    await Promise.all([alpha.$disconnect(), beta.$disconnect(), core.$disconnect()]);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
