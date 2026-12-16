import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AuditAction,
  CampaignStatus,
  ErrorCode,
  type CampaignDetail,
  type CampaignInput,
  type DistrictCampaignInput,
  type DistrictCampaignPatch,
  type PageQuery,
  type PageResult,
} from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { createValidationPipe } from '../../common/pipes/validation.pipe';
import { AuditService } from '../../core/audit/audit.service';
import { CampaignsRepository } from './campaigns.repository';
import {
  assertCampaignCapacity,
  campaignChanges,
  campaignStatus,
  districtScope,
  invalidCampaign,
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

/** Reglas de gestión de campañas del colegio y del distrito. */
@Injectable()
export class CampaignsService {
  constructor(
    private readonly repository: CampaignsRepository,
    private readonly audit: AuditService,
  ) {}

  /** Devuelve una página del origen habilitado por la ruta. */
  async list(query: PageQuery, district = false): Promise<PageResult<CampaignDetail>> {
    const [rows, total] = await this.repository.list(query, district);
    const now = new Date();
    return {
      items: rows.map((row) => toCampaignDetail(row, now)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** Lee una campaña; responde 404 si el UUID no pertenece al origen consultado. */
  async find(id: string, district = false): Promise<CampaignDetail> {
    return toCampaignDetail(found(await this.repository.find(id, district)), new Date());
  }

  /** Crea en el colegio de la sesión y devuelve 409 si se alcanzó el tope. */
  async createInstitutional(input: CampaignInput): Promise<CampaignDetail> {
    const actor = RequestContext.getUserOrThrow().id;
    const row = await this.repository.createInstitutional(
      (now) => newCampaign(input, actor, now),
      assertCampaignCapacity,
    );
    return this.record(AuditAction.CAMPAIGN_CREATED, toCampaignDetail(row, new Date()));
  }

  /** Crea en el distrito con el alcance seleccionado por el superadmin. */
  async createDistrict(input: DistrictCampaignInput): Promise<CampaignDetail> {
    const data = newCampaign(input, RequestContext.getUserOrThrow().id, new Date());
    const row = await this.repository.createDistrict({ ...data, ...districtScope(input) });
    return this.record(AuditAction.CAMPAIGN_CREATED, toCampaignDetail(row, new Date()));
  }

  /** Protege los campos de Graduados y aplica el tope antes de reabrir. */
  async updateInstitutional(id: string, body: unknown): Promise<CampaignDetail> {
    const row = await this.repository.updateInstitutional(id, async (current, now, countOpen) => {
      const before = found(current);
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
      const changes = campaignChanges(before, input, now);
      if (
        campaignStatus(before, now) === CampaignStatus.CLOSED &&
        changes.status === CampaignStatus.ACTIVE
      ) {
        assertCampaignCapacity(await countOpen());
      }
      return changes;
    });
    return this.record(AuditAction.CAMPAIGN_UPDATED, toCampaignDetail(row, new Date()));
  }

  /** Edita la campaña distrital y protege su alcance una vez iniciada. */
  async updateDistrict(id: string, input: DistrictCampaignPatch): Promise<CampaignDetail> {
    patchFields(
      Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)),
    );
    const row = await this.repository.updateDistrict(id, (current, now) => {
      const before = found(current);
      return { ...campaignChanges(before, input, now), ...districtScope(input, before, now) };
    });
    return this.record(AuditAction.CAMPAIGN_UPDATED, toCampaignDetail(row, new Date()));
  }

  private async record(
    action: typeof AuditAction.CAMPAIGN_CREATED | typeof AuditAction.CAMPAIGN_UPDATED,
    campaign: CampaignDetail,
  ) {
    await this.audit.log({
      action,
      entityType: 'campaign',
      entityId: campaign.id,
      metadata: { origin: campaign.origin },
    });
    // TODO(T3.2): al pasar a ACTIVE, resolver los userId elegibles y emitir CAMPAIGN_NEW
    // con NotificationsService.notifyMany. El tenantId institucional sale de RequestContext.
    return campaign;
  }
}
