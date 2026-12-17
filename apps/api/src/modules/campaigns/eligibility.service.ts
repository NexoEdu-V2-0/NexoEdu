import { Injectable } from '@nestjs/common';
import type { EligibilityCriteria } from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { EligibilityRepository, type EligibleCampaignRow } from './eligibility.repository';
import { bogotaToday, toStudentFilter } from './eligibility.rules';

/**
 * Quién puede ver cada campaña (HU-42). Lo usan Mis campañas (HU-44), el
 * seguimiento (HU-47), Graduados y las notificaciones de campaña.
 *
 * Para revisar a un solo estudiante sin ir a la base está la función pura
 * `isEligible` de `eligibility.rules.ts`.
 */
@Injectable()
export class EligibilityService {
  constructor(private readonly repository: EligibilityRepository) {}

  /**
   * Campañas abiertas que el estudiante cumple en el colegio de la petición,
   * con el estado de su inscripción.
   * @param studentId Id del estudiante en el schema del colegio.
   * @param now Instante actual; se puede fijar en pruebas.
   * @returns institucionales y distritales, primero Graduados. Vacío si el id
   *   no es de un estudiante de este colegio.
   * @throws Error si la petición no tiene colegio (el TenantGuard ya lo impide).
   */
  listEligibleCampaigns(studentId: string, now = new Date()): Promise<EligibleCampaignRow[]> {
    const { id, schemaName } = RequestContext.getTenantOrThrow();
    return this.repository.listEligibleCampaigns(
      { id, schemaName },
      studentId,
      now,
      bogotaToday(now),
    );
  }

  /**
   * Cuántos estudiantes de un colegio cumplen los criterios de una campaña.
   * @param criteria Criterios de la campaña.
   * @param schemaName Colegio a contar; por defecto, el de la petición. Las
   *   distritales lo pasan para recorrer cada colegio de su alcance.
   * @param now Instante actual; se puede fijar en pruebas.
   * @returns el número de estudiantes elegibles.
   */
  countEligible(
    criteria: EligibilityCriteria,
    schemaName = currentSchema(),
    now = new Date(),
  ): Promise<number> {
    return this.repository.countStudents(schemaName, toStudentFilter(criteria, bogotaToday(now)));
  }

  /**
   * Ids de los estudiantes de un colegio que cumplen los criterios de una campaña.
   * @param criteria Criterios de la campaña.
   * @param schemaName Colegio a revisar; por defecto, el de la petición.
   * @param now Instante actual; se puede fijar en pruebas.
   * @returns los ids, en orden estable.
   */
  listEligibleStudentIds(
    criteria: EligibilityCriteria,
    schemaName = currentSchema(),
    now = new Date(),
  ): Promise<string[]> {
    return this.repository.listStudentIds(schemaName, toStudentFilter(criteria, bogotaToday(now)));
  }
}

function currentSchema(): string {
  return RequestContext.getTenantOrThrow().schemaName;
}
