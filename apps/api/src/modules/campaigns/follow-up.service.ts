import { Injectable, NotFoundException } from '@nestjs/common';
import {
  CampaignOrigin,
  type CampaignFollowUp,
  type CampaignFollowUpQuery,
  type CampaignFollowUpStudent,
  type EligibilityCriteria,
} from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { buildXlsxSheet } from '../../common/utils/xlsx-sheet';
import type { DistrictCampaign } from '../../generated/core/client';
import { readCriteria, toCampaignDetail } from './campaigns.rules';
import { bogotaToday, toStudentFilter } from './eligibility.rules';
import { EligibilityService } from './eligibility.service';
import {
  FollowUpRepository,
  type CampaignRef,
  type FollowUpFilter,
  type FollowUpStudentRow,
} from './follow-up.repository';
import {
  buildFollowUpRows,
  FOLLOW_UP_HEADERS,
  pageSlices,
  percentUpdated,
} from './follow-up.rules';

/** Colegio que se recorre en el seguimiento. `name` es null en las institucionales. */
interface SchoolTarget {
  schemaName: string;
  name: string | null;
}

/** Campaña ya resuelta: a qué inscripciones mirar, con qué criterios y en qué colegios. */
interface FollowUpTarget {
  ref: CampaignRef;
  criteria: EligibilityCriteria;
  title: string;
  endsAt: Date | null;
  schools: SchoolTarget[];
}

/** Archivo Excel listo para descargar. */
export interface FollowUpXlsxFile {
  content: Buffer;
  fileName: string;
}

function campaignNotFound(): never {
  throw new NotFoundException('No encontramos esa campaña.');
}

/** Seguimiento de una campaña: cuántos actualizaron y quiénes faltan (HU-47). */
@Injectable()
export class FollowUpService {
  constructor(
    private readonly repository: FollowUpRepository,
    private readonly eligibility: EligibilityService,
  ) {}

  /**
   * Conteos y una página de estudiantes del seguimiento.
   * @param origin `INSTITUTIONAL` (colegio del admin) o `DISTRICT` (todos los colegios del alcance).
   * @param id Id de la campaña.
   * @param query Página, búsqueda por nombre y estado.
   * @returns los conteos sobre los elegibles de hoy y la página pedida.
   * @throws NotFoundException si la campaña no existe en ese origen (o es de otro colegio).
   */
  async getFollowUp(
    origin: CampaignOrigin,
    id: string,
    query: CampaignFollowUpQuery,
  ): Promise<CampaignFollowUp> {
    return this.summarize(await this.resolve(origin, id), query);
  }

  /**
   * Seguimiento de una distrital contando solo el colegio de la sesión (HU-98).
   * Quien llama ya verificó que la campaña está publicada y alcanza a ese colegio.
   * @param campaign Fila de la campaña distrital.
   * @param query Página, búsqueda por nombre y estado.
   * @returns los conteos y estudiantes de este colegio; `schoolName` va en `null`.
   */
  getSchoolDistrictFollowUp(
    campaign: DistrictCampaign,
    query: CampaignFollowUpQuery,
  ): Promise<CampaignFollowUp> {
    const { schemaName } = RequestContext.getTenantOrThrow();
    return this.summarize(
      {
        ref: { origin: CampaignOrigin.DISTRICT, id: campaign.id },
        criteria: readCriteria(campaign),
        title: campaign.title,
        endsAt: campaign.endsAt,
        schools: [{ schemaName, name: null }],
      },
      query,
    );
  }

  /** Suma los conteos de los colegios pedidos y arma la página de estudiantes. */
  private async summarize(
    target: FollowUpTarget,
    query: CampaignFollowUpQuery,
  ): Promise<CampaignFollowUp> {
    const now = new Date();
    const criteria = toStudentFilter(target.criteria, bogotaToday(now));
    const filter: FollowUpFilter = { criteria, state: query.state, search: query.search };

    let eligible = 0;
    let enrolled = 0;
    let updated = 0;
    const totals: number[] = [];
    // Una distrital recorre los colegios uno por uno, cada uno con su schema.
    // Para una campaña está bien; los tableros usan las métricas ya calculadas.
    for (const school of target.schools) {
      eligible += await this.eligibility.countEligible(target.criteria, school.schemaName, now);
      const counts = await this.repository.countEnrollments(
        school.schemaName,
        target.ref,
        criteria,
      );
      enrolled += counts.enrolled;
      updated += counts.updated;
      totals.push(await this.repository.countStudents(school.schemaName, target.ref, filter));
    }

    const items: CampaignFollowUpStudent[] = [];
    for (const slice of pageSlices(totals, query.page, query.pageSize)) {
      const school = target.schools[slice.index]!;
      const rows = await this.repository.listStudents(
        school.schemaName,
        target.ref,
        filter,
        slice.skip,
        slice.take,
      );
      items.push(...rows.map((row) => toFollowUpStudent(row, school.name)));
    }

    return {
      eligible,
      enrolled,
      updated,
      missing: eligible - updated,
      percentUpdated: percentUpdated(updated, eligible),
      students: {
        items,
        total: totals.reduce((sum, total) => sum + total, 0),
        page: query.page,
        pageSize: query.pageSize,
      },
    };
  }

  /**
   * El mismo seguimiento en Excel, con todos los estudiantes del filtro (sin paginar).
   * @returns el contenido del .xlsx y el nombre del archivo.
   * @throws NotFoundException si la campaña no existe en ese origen.
   */
  async getFollowUpXlsx(
    origin: CampaignOrigin,
    id: string,
    query: Pick<CampaignFollowUpQuery, 'state' | 'search'>,
  ): Promise<FollowUpXlsxFile> {
    const now = new Date();
    const target = await this.resolve(origin, id);
    const criteria = toStudentFilter(target.criteria, bogotaToday(now));
    const filter: FollowUpFilter = { criteria, state: query.state, search: query.search };
    const rows: CampaignFollowUpStudent[] = [];
    for (const school of target.schools) {
      const students = await this.repository.listStudents(school.schemaName, target.ref, filter);
      rows.push(...students.map((row) => toFollowUpStudent(row, school.name)));
    }
    const schoolName =
      origin === CampaignOrigin.INSTITUTIONAL
        ? await this.repository.findSchoolName(RequestContext.getTenantOrThrow().id)
        : '';
    return {
      content: await buildXlsxSheet(
        'Seguimiento',
        FOLLOW_UP_HEADERS,
        buildFollowUpRows(rows, schoolName),
      ),
      fileName: `seguimiento-${id.slice(0, 8)}.xlsx`,
    };
  }

  /** Resuelve la campaña y sus destinatarios con el mismo filtro de pendientes. */
  async listMissingRecipients(origin: CampaignOrigin, id: string) {
    const target = await this.resolve(origin, id);
    const missing = await this.repository.listMissingRecipients(
      target.schools.map(({ schemaName }) => schemaName),
      target.ref,
      toStudentFilter(target.criteria, bogotaToday(new Date())),
    );
    const schoolName =
      origin === CampaignOrigin.INSTITUTIONAL
        ? await this.repository.findSchoolName(RequestContext.getTenantOrThrow().id)
        : 'La Alcaldía de Barranquilla';
    return { ...missing, schoolName, title: target.title, endsAt: target.endsAt };
  }

  /** Busca la campaña en su origen y arma la lista de colegios a recorrer. */
  private async resolve(origin: CampaignOrigin, id: string): Promise<FollowUpTarget> {
    const now = new Date();
    const ref = { origin, id };
    if (origin === CampaignOrigin.INSTITUTIONAL) {
      // El colegio sale de la sesión: una campaña de otro colegio no existe aquí (404).
      const row = (await this.repository.findInstitutional(id)) ?? campaignNotFound();
      const { schemaName } = RequestContext.getTenantOrThrow();
      return {
        ref,
        criteria: toCampaignDetail(row, now).criteria,
        title: row.title,
        endsAt: row.endsAt,
        schools: [{ schemaName, name: null }],
      };
    }
    const row = (await this.repository.findDistrict(id)) ?? campaignNotFound();
    const schools = await this.repository.listScopeSchools(row);
    return {
      ref,
      criteria: toCampaignDetail(row, now).criteria,
      title: row.title,
      endsAt: row.endsAt,
      schools: schools.map((school) => ({ schemaName: school.schemaName, name: school.name })),
    };
  }
}

/** Pasa la fila de la base a la forma del contrato. */
function toFollowUpStudent(
  row: FollowUpStudentRow,
  schoolName: string | null,
): CampaignFollowUpStudent {
  // Hay como mucho una inscripción por estudiante y campaña (índice único).
  const enrollment = row.campaignEnrollments[0];
  return {
    studentId: row.id,
    firstNames: row.firstNames,
    lastNames: row.lastNames,
    gradeCode: row.gradeCode,
    groupName: row.groupName,
    schoolName,
    enrollmentStatus: enrollment?.status ?? null,
    enrolledAt: enrollment?.enrolledAt.toISOString() ?? null,
    enrollmentUpdatedAt: enrollment?.updatedAt.toISOString() ?? null,
  };
}
