import { Injectable, NotFoundException } from '@nestjs/common';
import {
  CampaignOrigin,
  FollowUpState,
  type CampaignFollowUp,
  type CampaignFollowUpQuery,
  type CampaignListQuery,
  type PageResult,
  type SchoolDistrictCampaign,
} from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import type { DistrictCampaign } from '../../generated/core/client';
import { StorageService } from '../../infrastructure/storage/storage.service';
import { toCampaignStages } from './campaign-stages.rules';
import { campaignStatus, readCriteria } from './campaigns.rules';
import { bogotaToday, toStudentFilter } from './eligibility.rules';
import { EligibilityService } from './eligibility.service';
import { FollowUpRepository } from './follow-up.repository';
import { FollowUpService } from './follow-up.service';
import { SchoolDistrictCampaignsRepository } from './school-district-campaigns.repository';

/**
 * Campañas distritales vistas desde un colegio (HU-98). Es solo consulta, y el
 * colegio siempre sale de la sesión: nunca se cuenta nada de otro.
 */
@Injectable()
export class SchoolDistrictCampaignsService {
  constructor(
    private readonly repository: SchoolDistrictCampaignsRepository,
    private readonly followUps: FollowUpRepository,
    private readonly followUp: FollowUpService,
    private readonly eligibility: EligibilityService,
    private readonly storage: StorageService,
  ) {}

  /**
   * Distritales que alcanzan al colegio, con el avance de sus estudiantes.
   * @param query Página, búsqueda por título y orden.
   */
  async list(query: CampaignListQuery): Promise<PageResult<SchoolDistrictCampaign>> {
    const [rows, total] = await this.repository.list(await this.currentSchool(), query);
    return {
      items: await Promise.all(rows.map((row) => this.toView(row))),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /**
   * Una distrital con el avance del colegio.
   * @throws NotFoundException si es un borrador o no alcanza al colegio.
   */
  async find(id: string): Promise<SchoolDistrictCampaign> {
    return this.toView(await this.findVisible(id));
  }

  /**
   * Estudiantes del colegio que participaron y los que faltan.
   * @throws NotFoundException si es un borrador o no alcanza al colegio.
   */
  async getFollowUp(id: string, query: CampaignFollowUpQuery): Promise<CampaignFollowUp> {
    return this.followUp.getSchoolDistrictFollowUp(await this.findVisible(id), query);
  }

  private currentSchool() {
    return this.repository.findSchoolPlace(RequestContext.getTenantOrThrow().id);
  }

  /** Responde 404 y no 403 para no confirmar que existe una campaña ajena. */
  private async findVisible(id: string): Promise<DistrictCampaign> {
    const row = await this.repository.find(await this.currentSchool(), id);
    if (!row) throw new NotFoundException('No encontramos esa campaña.');
    return row;
  }

  private async toView(row: DistrictCampaign): Promise<SchoolDistrictCampaign> {
    const now = new Date();
    const { schemaName } = RequestContext.getTenantOrThrow();
    const criteria = readCriteria(row);
    const [eligible, updated, imageUrl] = await Promise.all([
      this.eligibility.countEligible(criteria, schemaName, now),
      this.followUps.countStudents(
        schemaName,
        { origin: CampaignOrigin.DISTRICT, id: row.id },
        { criteria: toStudentFilter(criteria, bogotaToday(now)), state: FollowUpState.UPDATED },
      ),
      row.imageKey ? this.storage.getSignedUrl(row.imageKey) : null,
    ]);
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      category: row.category,
      stages: toCampaignStages(row),
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
      status: campaignStatus(row, now),
      imageUrl,
      eligible,
      updated,
    };
  }
}
