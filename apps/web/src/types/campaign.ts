/**
 * Estado de una campaña tal como lo guarda la base (`contratos.md §3`, enum `CampaignStatus`).
 * TODO(T3.1): reemplazar por `CampaignStatus` de `@nexoedu/shared` cuando llegue en S3.
 */
export type CampaignStatus = 'DRAFT' | 'ACTIVE' | 'CLOSED';
