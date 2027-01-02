import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  AuditAction,
  CampaignStatus,
  ErrorCode,
  type CampaignDetail,
  type CampaignInput,
  type DistrictCampaignInput,
  type DistrictCampaignPatch,
  type CampaignListQuery,
  type PageResult,
  type CampaignOrigin,
} from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { createValidationPipe } from '../../common/pipes/validation.pipe';
import { AuditService } from '../../core/audit/audit.service';
import { CatalogService } from '../../core/catalogs/catalog.service';
import { buildCampaignImageKey } from '../../infrastructure/storage/storage.rules';
import { processImage } from '../../infrastructure/storage/process-image';
import { StorageService } from '../../infrastructure/storage/storage.service';
import { storedDocument } from './campaign-documents.rules';
import { CampaignNotifier } from './campaign-notifier';
import { CampaignsRepository } from './campaigns.repository';
import {
  assertCampaignCapacity,
  assertDiscardable,
  campaignChanges,
  campaignStatus,
  districtScope,
  invalidCampaign,
  isAnnounceable,
  newCampaign,
  toCampaignDetail,
} from './campaigns.rules';
import { CampaignPatchDto } from './dto/campaign.dto';

const validation = createValidationPipe();
const GRADUATES_EDITABLE = ['title', 'description', 'emailMessage'];

function found<T>(row: T | null): T {
  if (!row) throw new NotFoundException('No encontramos esa campaña.');
  return row;
}

function patchFields(body: unknown): string[] {
  const fields =
    typeof body === 'object' && body !== null && !Array.isArray(body)
      ? Object.entries(body)
          .filter(([, value]) => value !== undefined)
          .map(([field]) => field)
      : [];
  if (!fields.length) invalidCampaign('body', 'Envía al menos un campo para editar la campaña.');
  return fields;
}

/** Lo que otros módulos pueden saber de una campaña para mostrarla. */
export interface CampaignSummary {
  id: string;
  origin: CampaignOrigin;
  title: string;
  startsAt: Date;
  /** Solo Graduados no tiene cierre. */
  endsAt: Date | null;
  status: CampaignStatus;
}

type SummaryRow = Omit<CampaignSummary, 'origin'>;

/** Reglas de gestión de campañas del colegio y del distrito. */
@Injectable()
export class CampaignsService {
  private readonly logger = new Logger(CampaignsService.name);

  constructor(
    private readonly repository: CampaignsRepository,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
    private readonly notifier: CampaignNotifier,
    private readonly catalogs: CatalogService,
  ) {}

  /** Devuelve una página del origen habilitado por la ruta. */
  async list(query: CampaignListQuery, district = false): Promise<PageResult<CampaignDetail>> {
    const [rows, total] = await this.repository.list(query, district);
    const now = new Date();
    return {
      items: await Promise.all(rows.map((row) => this.detail(row, now))),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** Lee una campaña; responde 404 si el UUID no pertenece al origen consultado. */
  async find(id: string, district = false): Promise<CampaignDetail> {
    return this.detail(found(await this.repository.find(id, district)));
  }

  /**
   * Datos para mostrar campañas que otro módulo solo conoce por id (los tableros).
   * @param ids campañas buscadas; las que no existan simplemente no vienen.
   * @param includeInstitutional `true` para buscar también en el colegio de la sesión.
   * @returns título, fechas, origen y estado actual (vencida cuenta como cerrada).
   */
  async findSummaries(ids: string[], includeInstitutional: boolean): Promise<CampaignSummary[]> {
    if (ids.length === 0) return [];
    const rows = await this.repository.listByIds(ids, includeInstitutional);
    const now = new Date();
    const summarize = (origin: CampaignOrigin) => (row: SummaryRow) => ({
      id: row.id,
      origin,
      title: row.title,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      status: campaignStatus(row, now),
    });
    return [
      ...rows.district.map(summarize('DISTRICT')),
      ...rows.institutional.map(summarize('INSTITUTIONAL')),
    ];
  }

  /** Crea en el colegio de la sesión y devuelve 409 si se alcanzó el tope. */
  async createInstitutional(input: CampaignInput): Promise<CampaignDetail> {
    await this.assertGenders(input.criteria);
    const actor = RequestContext.getUserOrThrow().id;
    const row = await this.repository.createInstitutional(
      (now) => newCampaign(input, actor, now),
      assertCampaignCapacity,
    );
    return this.record(AuditAction.CAMPAIGN_CREATED, await this.detail(row));
  }

  /** Crea en el distrito con el alcance seleccionado por el superadmin. */
  async createDistrict(input: DistrictCampaignInput): Promise<CampaignDetail> {
    await this.assertGenders(input.criteria);
    const data = newCampaign(input, RequestContext.getUserOrThrow().id, new Date());
    const row = await this.repository.createDistrict({ ...data, ...districtScope(input) });
    return this.record(AuditAction.CAMPAIGN_CREATED, await this.detail(row));
  }

  /** Protege los campos de Graduados y aplica el tope antes de reabrir. */
  async updateInstitutional(id: string, body: unknown): Promise<CampaignDetail> {
    let wasAnnounceable = false;
    const row = await this.repository.updateInstitutional(id, async (current, now, countOpen) => {
      const before = found(current);
      wasAnnounceable = isAnnounceable(before, now);
      const fields = patchFields(body);
      if (before.isSystemCampaign && fields.some((field) => !GRADUATES_EDITABLE.includes(field))) {
        await this.audit.log({
          action: AuditAction.CAMPAIGN_UPDATED,
          entityType: 'campaign',
          entityId: id,
          metadata: { reason: ErrorCode.SYSTEM_CAMPAIGN_LOCKED },
        });
        throw new ConflictException({
          code: ErrorCode.SYSTEM_CAMPAIGN_LOCKED,
          message:
            'En Graduados solo puedes editar el título, la descripción y el mensaje de correo.',
        });
      }
      // Primero revisamos los campos protegidos para devolver 409 aunque el valor enviado sea inválido.
      const input: CampaignPatchDto = await validation.transform(body, {
        type: 'body',
        metatype: CampaignPatchDto,
      });
      await this.assertGenders(input.criteria);
      const changes = campaignChanges(before, input, now);
      if (
        campaignStatus(before, now) === CampaignStatus.CLOSED &&
        changes.status === CampaignStatus.ACTIVE
      ) {
        assertCampaignCapacity(await countOpen());
      }
      return changes;
    });
    return this.record(AuditAction.CAMPAIGN_UPDATED, await this.detail(row), wasAnnounceable);
  }

  /** Edita la campaña distrital y protege su alcance una vez iniciada. */
  async updateDistrict(id: string, input: DistrictCampaignPatch): Promise<CampaignDetail> {
    patchFields(
      Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)),
    );
    await this.assertGenders(input.criteria);
    let wasAnnounceable = false;
    const row = await this.repository.updateDistrict(id, (current, now) => {
      const before = found(current);
      wasAnnounceable = isAnnounceable(before, now);
      return { ...campaignChanges(before, input, now), ...districtScope(input, before, now) };
    });
    return this.record(AuditAction.CAMPAIGN_UPDATED, await this.detail(row), wasAnnounceable);
  }

  /**
   * Elimina para siempre un borrador y su imagen (HU-107, ADR 0018).
   * @throws 404 si no existe (o es de otro colegio) y 409 si ya se publicó o es Graduados.
   */
  async discard(id: string, district = false): Promise<void> {
    const assert = (row: Parameters<typeof assertDiscardable>[0] | null) =>
      assertDiscardable(found(row));
    const deleted = district
      ? await this.repository.deleteDistrict(id, assert)
      : await this.repository.deleteInstitutional(id, assert);
    if (deleted.imageKey) await this.deleteQuietly(deleted.imageKey);
    const documentKey = 'document' in deleted ? storedDocument(deleted.document)?.fileKey : null;
    if (documentKey) await this.deleteQuietly(documentKey);
    await this.audit.log({
      action: AuditAction.CAMPAIGN_DISCARDED,
      entityType: 'campaign',
      entityId: id,
      metadata: { origin: district ? 'DISTRICT' : 'INSTITUTIONAL' },
    });
  }

  /**
   * Cambia la imagen de la tarjeta de una campaña del colegio o del distrito.
   * @param file archivo en memoria que dejó multer; `undefined` si no mandaron `image`.
   * @throws 404 si la campaña no existe (o es de otro colegio), 400 `VALIDATION_FAILED`
   *   si falta el archivo y 400 `FILE_TYPE_NOT_ALLOWED` si no es una imagen válida.
   */
  async updateImage(
    id: string,
    file: { buffer: Buffer } | undefined,
    district = false,
  ): Promise<CampaignDetail> {
    const before = found(await this.repository.find(id, district));
    if (!file) invalidCampaign('image', 'Envía la imagen en el campo "image".');
    const data = await processImage(file.buffer);
    // La clave lleva el id del colegio de la sesión, nunca algo que mande el cliente.
    const owner = district ? 'district' : RequestContext.getTenantOrThrow().id;
    const key = buildCampaignImageKey(owner);
    await this.storage.put(key, data, 'image/webp');
    let row: Awaited<ReturnType<CampaignsRepository['updateImageKey']>>;
    try {
      row = await this.repository.updateImageKey(id, key, district);
    } catch (error) {
      // Si la base falla, no dejamos una imagen huérfana en el almacenamiento.
      await this.deleteQuietly(key);
      throw error;
    }
    // La imagen anterior se borra después de guardar la nueva: si algo falla antes, la campaña no se queda sin imagen.
    if (before.imageKey) await this.deleteQuietly(before.imageKey);
    await this.audit.log({
      action: AuditAction.CAMPAIGN_IMAGE_UPDATED,
      entityType: 'campaign',
      entityId: id,
      metadata: { campaignId: id },
    });
    return this.detail(row);
  }

  /** Responde 400 si algún género de los criterios no está en el catálogo. */
  private async assertGenders(criteria: CampaignInput['criteria']): Promise<void> {
    for (const genderCode of criteria?.genderCodes ?? []) {
      await this.catalogs.assertValid({ genderCode });
    }
  }

  /** Respuesta de la campaña con la URL firmada de su imagen (o `null` si no tiene). */
  private async detail(
    row: Parameters<typeof toCampaignDetail>[0],
    now = new Date(),
  ): Promise<CampaignDetail> {
    const imageUrl = row.imageKey ? await this.storage.getSignedUrl(row.imageKey) : null;
    return toCampaignDetail(row, now, imageUrl);
  }

  // Borrar un archivo viejo es limpieza: si falla, lo anotamos (sin datos personales) y seguimos.
  private async deleteQuietly(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch {
      this.logger.warn(`No se pudo borrar un archivo de almacenamiento: ${key}`);
    }
  }

  private async record(
    action: typeof AuditAction.CAMPAIGN_CREATED | typeof AuditAction.CAMPAIGN_UPDATED,
    campaign: CampaignDetail,
    wasAnnounceable = false,
  ) {
    await this.audit.log({
      action,
      entityType: 'campaign',
      entityId: campaign.id,
      metadata: { origin: campaign.origin },
    });
    // Solo avisamos cuando pasa a estar publicada; las demás ediciones no repiten el aviso.
    const published = { ...campaign, startsAt: new Date(campaign.startsAt) };
    const endsAt = campaign.endsAt ? new Date(campaign.endsAt) : null;
    if (!wasAnnounceable && isAnnounceable({ ...published, endsAt }, new Date())) {
      await this.notifier.onCampaignPublished(campaign);
    }
    return campaign;
  }
}
