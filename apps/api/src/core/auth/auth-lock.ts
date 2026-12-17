import type { Prisma } from '../../generated/core/client';

/** Bloquea la fila de la cuenta durante un cambio de credenciales, sesión o enlace. */
export async function lockAuthUser(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM public.users WHERE id = ${userId}::uuid FOR UPDATE`;
}
