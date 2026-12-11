// TODO(T1.13): borrar este archivo cuando Daniel publique GET /tenants,
// GET /tenants/:id y POST /tenants/:id/retry-provisioning.
//
// Mientras tanto la lista y el detalle salen de aquí. Todos los datos son
// ficticios. Imita lo que hará la API, incluido que un colegio en PROVISIONING
// pase a ACTIVE unos segundos después, para ver el refresco del detalle.
import { ErrorCode, TenantStatus, type PageResult, type TenantSummary } from '@nexoedu/shared';
import { ApiError } from '@/lib/api/client';
import type { TenantDetail, TenantListParams } from './types';

// Cuánto "tarda" la preparación simulada de un colegio.
const MOCK_PROVISIONING_MS = 8000;

const tenants: TenantDetail[] = [
  demoTenant(1, 'Colegio Demo Las Flores', 5, 'Riomar', TenantStatus.ACTIVE, 412),
  demoTenant(
    2,
    'Institución Educativa Demo El Prado',
    1,
    'Norte-Centro Histórico',
    TenantStatus.ACTIVE,
    865,
  ),
  demoTenant(3, 'Colegio Demo San Felipe', 2, 'Metropolitana', TenantStatus.ERROR, 0),
  demoTenant(4, 'Escuela Demo La Paz', 3, 'Suroccidente', TenantStatus.PROVISIONING, 0),
  demoTenant(5, 'Colegio Demo Rebolo', 4, 'Suroriente', TenantStatus.INACTIVE, 230),
];

// Cuándo termina la preparación de cada colegio en PROVISIONING.
const readyAt = new Map<string, number>([[tenants[3].id, Date.now() + MOCK_PROVISIONING_MS]]);

function demoTenant(
  n: number,
  name: string,
  localityId: number,
  localityName: string,
  status: TenantStatus,
  studentCount: number,
): TenantDetail {
  const ready = status === TenantStatus.ACTIVE || status === TenantStatus.INACTIVE;
  return {
    id: `00000000-0000-4000-8000-00000000000${n}`,
    name,
    daneCode: `10800100000${n}`,
    status,
    locality: { id: localityId, name: localityName },
    createdAt: `2026-12-0${n}T15:00:00.000Z`,
    admins: [
      {
        id: `00000000-0000-4000-9000-00000000000${n}`,
        email: `admin${n}@colegio-demo.edu.co`,
        status: ready ? 'ACTIVE' : 'PENDING_ACTIVATION',
      },
    ],
    studentCount,
    schemaVersion: ready ? '20261210000000_init_tenant' : null,
    provisioningError:
      status === TenantStatus.ERROR ? 'No se pudo enviar la invitación al administrador.' : null,
  };
}

/** Pasa a ACTIVE los colegios cuya preparación simulada ya terminó. */
function finishProvisioning(tenant: TenantDetail): TenantDetail {
  const ready = readyAt.get(tenant.id);
  if (tenant.status === TenantStatus.PROVISIONING && ready !== undefined && Date.now() >= ready) {
    tenant.status = TenantStatus.ACTIVE;
    tenant.schemaVersion = '20261210000000_init_tenant';
    readyAt.delete(tenant.id);
  }
  return tenant;
}

function toSummary({
  id,
  name,
  daneCode,
  status,
  locality,
  createdAt,
}: TenantDetail): TenantSummary {
  return { id, name, daneCode, status, locality, createdAt };
}

function notFound(): ApiError {
  return new ApiError(404, {
    statusCode: 404,
    code: ErrorCode.NOT_FOUND,
    message: 'No encontramos ese colegio.',
    correlationId: 'mock',
  });
}

/** Simula `GET /tenants`: filtra, ordena por nombre y pagina. */
export async function listMockTenants(
  params: TenantListParams,
): Promise<PageResult<TenantSummary>> {
  const search = params.search?.toLowerCase();
  const matches = tenants
    .map(finishProvisioning)
    .filter((t) => !search || t.name.toLowerCase().includes(search) || t.daneCode.includes(search))
    .filter((t) => !params.status || t.status === params.status)
    .filter((t) => !params.localityId || t.locality.id === params.localityId)
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));

  const start = (params.page - 1) * params.pageSize;
  return {
    items: matches.slice(start, start + params.pageSize).map(toSummary),
    total: matches.length,
    page: params.page,
    pageSize: params.pageSize,
  };
}

/** Simula `GET /tenants/:id`. */
export async function getMockTenant(id: string): Promise<TenantDetail> {
  const tenant = tenants.find((t) => t.id === id);
  if (!tenant) throw notFound();
  return { ...finishProvisioning(tenant) };
}

/** Simula `POST /tenants/:id/retry-provisioning`: solo aplica a colegios en ERROR. */
export async function retryMockProvisioning(id: string): Promise<TenantSummary> {
  const tenant = tenants.find((t) => t.id === id);
  if (!tenant) throw notFound();
  if (tenant.status !== TenantStatus.ERROR) {
    throw new ApiError(409, {
      statusCode: 409,
      code: ErrorCode.CONFLICT,
      message: 'Este colegio no tiene una preparación fallida para reintentar.',
      correlationId: 'mock',
    });
  }
  tenant.status = TenantStatus.PROVISIONING;
  tenant.provisioningError = null;
  readyAt.set(tenant.id, Date.now() + MOCK_PROVISIONING_MS);
  return toSummary(tenant);
}

/** Guarda en la lista simulada el colegio que devuelve el alta simulada (T1.8). */
export function addMockTenant(summary: TenantSummary, adminEmail: string): void {
  tenants.push({
    ...summary,
    admins: [{ id: crypto.randomUUID(), email: adminEmail, status: 'PENDING_ACTIVATION' }],
    studentCount: 0,
    schemaVersion: null,
    provisioningError: null,
  });
  readyAt.set(summary.id, Date.now() + MOCK_PROVISIONING_MS);
}
