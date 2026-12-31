import { Injectable } from '@nestjs/common';
import type { CampaignCategory, CampaignOrigin, EnrollmentStatus } from '@nexoedu/shared';
import type { Prisma } from '../../generated/tenant/client';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';
import { tenantSql } from '../../tenant-platform/tenant-sql';
import type { StudentCriteriaFilter } from './eligibility.rules';

/** Una campaña abierta que el estudiante puede ver, con su inscripción si la tiene. */
export interface EligibleCampaignRow {
  origin: CampaignOrigin;
  id: string;
  title: string;
  description: string;
  category: CampaignCategory;
  startsAt: Date;
  /** Solo Graduados queda sin cierre. */
  endsAt: Date | null;
  isSystemCampaign: boolean;
  fieldsToUpdate: string[];
  imageKey: string | null;
  /** `null` si el estudiante todavía no se inscribió. */
  enrollmentStatus: EnrollmentStatus | null;
}

/** Colegio de la petición, tal como lo deja el TenantGuard en RequestContext. */
export interface EligibilitySchool {
  id: string;
  schemaName: string;
}

/** Consultas de elegibilidad de campañas (HU-42). */
@Injectable()
export class EligibilityRepository {
  constructor(private readonly tenants: TenantPrismaFactory) {}

  /**
   * Campañas abiertas que un estudiante cumple, institucionales y distritales,
   * en una sola consulta (es lo que la v1 hacía mal: una consulta por tarjeta).
   *
   * Partes de la consulta:
   * - `student`: el estudiante con su edad en la fecha de Bogotá.
   * - `school`: el colegio y su localidad (sale del barrio del colegio).
   * - `open_campaigns`: las institucionales del colegio más las distritales
   *   cuyo alcance incluye al colegio, todas activas y dentro de sus fechas.
   * - Al final se aplican los criterios y se trae la inscripción del estudiante.
   *
   * Los enums de estado se comparan como texto porque `public` y cada schema de
   * colegio tienen su propio tipo `StudentStatus`, y Postgres no los mezcla.
   * @param school Colegio de la petición.
   * @param studentId Estudiante del colegio.
   * @param now Instante actual (para saber qué campañas están abiertas).
   * @param today Fecha de hoy en Bogotá, `YYYY-MM-DD` (para la edad).
   * @returns las campañas, primero Graduados y luego las que cierran antes.
   */
  listEligibleCampaigns(
    school: EligibilitySchool,
    studentId: string,
    now: Date,
    today: string,
  ): Promise<EligibleCampaignRow[]> {
    const schema = tenantSql(school.schemaName);
    return this.tenants.forSchema(school.schemaName).$queryRaw<EligibleCampaignRow[]>`
      WITH student AS (
        SELECT id, grade_code, status::text AS status, gender_code, locality_id, neighborhood_id,
               ready_to_graduate,
               date_part('year', age(${today}::date, birth_date))::int AS age
        FROM ${schema}.students
        WHERE id = ${studentId}::uuid
          -- Un inactivo no cumple ninguna campaña (ver eligibility.rules.ts).
          AND status::text <> 'INACTIVE'
      ),
      school AS (
        SELECT t.id, n.locality_id
        FROM public.tenants t
        JOIN public.neighborhoods n ON n.id = t.neighborhood_id
        WHERE t.id = ${school.id}::uuid
      ),
      open_campaigns AS (
        SELECT 'INSTITUTIONAL' AS origin, c.id, c.title, c.description, c.category::text AS category,
               c.starts_at, c.ends_at, c.is_system_campaign, c.fields_to_update, c.image_key,
               c.criteria_grades, c.criteria_statuses::text[] AS criteria_statuses,
               c.criteria_locality_ids, c.criteria_neighborhood_ids, c.criteria_gender_codes,
               c.criteria_min_age, c.criteria_max_age, c.criteria_ready_to_graduate
        FROM ${schema}.campaigns c
        WHERE c.status = 'ACTIVE'
          AND c.starts_at <= ${now}
          AND (c.ends_at IS NULL OR c.ends_at >= ${now})
        UNION ALL
        SELECT 'DISTRICT', d.id, d.title, d.description, d.category::text,
               d.starts_at, d.ends_at,
               false, d.fields_to_update, d.image_key,
               d.criteria_grades, d.criteria_statuses::text[],
               d.criteria_locality_ids, d.criteria_neighborhood_ids, d.criteria_gender_codes,
               d.criteria_min_age, d.criteria_max_age, d.criteria_ready_to_graduate
        FROM public.district_campaigns d
        CROSS JOIN school
        WHERE d.status = 'ACTIVE'
          AND d.starts_at <= ${now}
          AND d.ends_at >= ${now}
          AND (
            d.scope = 'ALL'
            OR (d.scope = 'LOCALITIES' AND school.locality_id = ANY (d.scope_locality_ids))
            OR (d.scope = 'TENANTS' AND school.id = ANY (d.scope_tenant_ids))
          )
      )
      SELECT c.origin, c.id, c.title, c.description, c.category,
             c.starts_at AS "startsAt", c.ends_at AS "endsAt",
             c.is_system_campaign AS "isSystemCampaign",
             COALESCE(c.fields_to_update, ARRAY[]::text[]) AS "fieldsToUpdate",
             c.image_key AS "imageKey",
             e.status::text AS "enrollmentStatus"
      FROM open_campaigns c
      CROSS JOIN student s
      LEFT JOIN ${schema}.campaign_enrollments e
        ON e.student_id = s.id
       AND e.campaign_origin::text = c.origin
       AND e.campaign_id = c.id
      -- Una lista vacía (o nula) no filtra; un valor nulo en edad o
      -- "por graduarse" tampoco.
      WHERE (COALESCE(cardinality(c.criteria_grades), 0) = 0
             OR s.grade_code = ANY (c.criteria_grades))
        AND (COALESCE(cardinality(c.criteria_statuses), 0) = 0
             OR s.status = ANY (c.criteria_statuses))
        AND (COALESCE(cardinality(c.criteria_gender_codes), 0) = 0
             OR s.gender_code = ANY (c.criteria_gender_codes))
        AND (COALESCE(cardinality(c.criteria_locality_ids), 0) = 0
             OR s.locality_id = ANY (c.criteria_locality_ids))
        AND (COALESCE(cardinality(c.criteria_neighborhood_ids), 0) = 0
             OR s.neighborhood_id = ANY (c.criteria_neighborhood_ids))
        AND (c.criteria_min_age IS NULL OR s.age >= c.criteria_min_age)
        AND (c.criteria_max_age IS NULL OR s.age <= c.criteria_max_age)
        AND (c.criteria_ready_to_graduate IS NULL
             OR c.criteria_ready_to_graduate = s.ready_to_graduate)
      ORDER BY c.is_system_campaign DESC, c.ends_at ASC NULLS LAST, c.title, c.id
    `;
  }

  /**
   * Cuenta los estudiantes de un colegio que cumplen un filtro.
   * @param schemaName Schema del colegio.
   * @param filter Criterios ya traducidos con `toStudentFilter`.
   * @returns cuántos estudiantes cumplen.
   */
  countStudents(schemaName: string, filter: StudentCriteriaFilter): Promise<number> {
    return this.tenants.forSchema(schemaName).student.count({ where: studentWhere(filter) });
  }

  /**
   * Ids de los estudiantes de un colegio que cumplen un filtro.
   * @param schemaName Schema del colegio.
   * @param filter Criterios ya traducidos con `toStudentFilter`.
   * @returns los ids, en orden estable.
   */
  async listStudentIds(schemaName: string, filter: StudentCriteriaFilter): Promise<string[]> {
    const rows = await this.tenants.forSchema(schemaName).student.findMany({
      where: studentWhere(filter),
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    return rows.map((row) => row.id);
  }
}

/**
 * Pasa el filtro de criterios a Prisma. Un campo `undefined` Prisma lo ignora
 * (no filtra). También lo usa el seguimiento de campañas.
 * @param filter Criterios ya traducidos con `toStudentFilter`.
 * @returns el `where` de estudiantes.
 */
export function studentWhere(filter: StudentCriteriaFilter): Prisma.StudentWhereInput {
  return {
    gradeCode: filter.gradeCodes && { in: filter.gradeCodes },
    status: { in: filter.statuses },
    genderCode: filter.genderCodes && { in: filter.genderCodes },
    localityId: filter.localityIds && { in: filter.localityIds },
    neighborhoodId: filter.neighborhoodIds && { in: filter.neighborhoodIds },
    readyToGraduate: filter.readyToGraduate,
    birthDate: { lte: filter.bornOnOrBefore, gt: filter.bornAfter },
  };
}
