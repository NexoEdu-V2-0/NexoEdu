import type { SchoolInfo, TenantStatus } from '@nexoedu/shared';

/**
 * Datos de "Mi institución". PROPUESTA: la API todavía no le entrega esto al admin
 * (ver docs/context/DEBT.md). Parte de `SchoolInfo`, que hoy solo ve el
 * estudiante, y le suma los datos oficiales. Cuando exista, el tipo se muda a
 * `@nexoedu/shared`.
 */
export interface MySchool extends Omit<SchoolInfo, 'neighborhood' | 'logoUrl'> {
  daneCode: string;
  status: TenantStatus;
  neighborhood: { id: number; name: string };
  locality: { id: number; name: string };
  createdAt: string;
}

/** Lo que edita el admin; un dato vacío va como `''`. */
export interface SchoolContactValues {
  principalName: string;
  address: string;
  phone: string;
  email: string;
  website: string;
}

/** Cuerpo propuesto de `PATCH /school`: solo lo que cambió; `null` borra el dato. */
export type UpdateSchoolContactRequest = Partial<Record<keyof SchoolContactValues, string | null>>;
