import { BadRequestException } from '@nestjs/common';
import { ErrorCode, type AccessMode, type AuditAction, type AuditLogItem } from '@nexoedu/shared';

/**
 * Palabras que delatan un dato que nunca debe quedar en la auditoría. Se
 * comparan sin distinguir mayúsculas, así `newPassword` o `refreshToken` también caen.
 */
const FORBIDDEN_KEY_PARTS = ['password', 'token', 'secret'];

/**
 * Quita de `metadata` las claves que parecen contraseñas, tokens o secretos.
 *
 * Es una red de seguridad: quien llama a `AuditService.log()` no debería
 * mandar esos datos, pero si se le escapa uno, no queda guardado para siempre
 * (la auditoría no se edita ni se borra).
 *
 * @param metadata datos extra que se quieren guardar.
 * @returns una copia sin las claves prohibidas, o `undefined` si no venía nada.
 */
export function sanitizeAuditMetadata(
  metadata: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!metadata) return undefined;
  return Object.fromEntries(
    Object.entries(metadata).filter(([key]) => {
      const lower = key.toLowerCase();
      return !FORBIDDEN_KEY_PARTS.some((part) => lower.includes(part));
    }),
  );
}

/** Bogotá es UTC-5 todo el año (no tiene horario de verano). */
const BOGOTA_OFFSET_MS = 5 * 60 * 60 * 1000;

/** Rango de `created_at` en UTC: `gte` incluido y `lt` excluido. */
export interface CreatedAtRange {
  gte?: Date;
  lt?: Date;
}

/**
 * Pasa un día `YYYY-MM-DD` de Bogotá al instante UTC en que empieza.
 * @param date día en formato `YYYY-MM-DD`.
 * @param daysToAdd días que se suman antes de convertir (1 = el día siguiente).
 */
function bogotaDayStartUtc(date: string, daysToAdd = 0): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + daysToAdd) + BOGOTA_OFFSET_MS);
}

/**
 * Convierte `from` y `to` (días de Bogotá, ambos incluidos) en un rango UTC.
 *
 * `to` se vuelve el inicio del día siguiente y se excluye: así entra todo el
 * último día sin tener que adivinar el último milisegundo.
 *
 * @param from primer día, opcional.
 * @param to último día, opcional.
 * @returns el rango; sin `from` ni `to` devuelve `{}`.
 * @throws BadRequestException (400, `VALIDATION_FAILED`) si `from` es posterior a `to`.
 */
export function buildCreatedAtRange(from?: string, to?: string): CreatedAtRange {
  // Las fechas YYYY-MM-DD se pueden comparar como texto.
  if (from && to && from > to) {
    throw new BadRequestException({
      statusCode: 400,
      code: ErrorCode.VALIDATION_FAILED,
      message: 'La fecha inicial no puede ser posterior a la final.',
      details: [{ field: 'from', message: 'Debe ser anterior o igual a "to".' }],
    });
  }
  const range: CreatedAtRange = {};
  if (from) range.gte = bogotaDayStartUtc(from);
  if (to) range.lt = bogotaDayStartUtc(to, 1);
  return range;
}

/** Fila de `audit_logs` tal como sale de la base. */
export interface AuditLogRow {
  id: string;
  createdAt: Date;
  action: string;
  actorUserId: string | null;
  actorRole: string | null;
  tenantId: string | null;
  entityType: string | null;
  entityId: string | null;
  accessMode: AccessMode;
  ip: string | null;
  correlationId: string | null;
  metadata: unknown;
}

/**
 * Arma el ítem de la API con los correos y nombres de colegio ya buscados.
 * @param row fila de la base.
 * @param emails correo por id de usuario.
 * @param tenantNames nombre por id de colegio.
 */
export function toAuditLogItem(
  row: AuditLogRow,
  emails: Map<string, string>,
  tenantNames: Map<string, string>,
): AuditLogItem {
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    // La columna es varchar: las acciones válidas las garantiza AuditService al escribir.
    action: row.action as AuditAction,
    actorUserId: row.actorUserId,
    actorEmail: row.actorUserId ? (emails.get(row.actorUserId) ?? null) : null,
    actorRole: row.actorRole,
    tenantId: row.tenantId,
    tenantName: row.tenantId ? (tenantNames.get(row.tenantId) ?? null) : null,
    entityType: row.entityType,
    entityId: row.entityId,
    accessMode: row.accessMode,
    ip: row.ip,
    correlationId: row.correlationId,
    metadata: row.metadata as Record<string, unknown> | null,
  };
}
