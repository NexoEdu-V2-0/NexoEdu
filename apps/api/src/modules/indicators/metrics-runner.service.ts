import { Injectable, Logger } from '@nestjs/common';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';
import { EligibilityService } from '../campaigns/eligibility.service';
import { alumniOccupation } from './metrics/alumni_occupation.metric';
import { campaignParticipation } from './metrics/campaign_participation.metric';
import { freshnessByLight } from './metrics/freshness_by_light.metric';
import { graduatesProgress } from './metrics/graduates_progress.metric';
import type { MetricContext } from './metrics/metric-context';
import { studentsByStatus } from './metrics/students_by_status.metric';
import { studentsTotal } from './metrics/students_total.metric';
import { MetricsRepository, type MetricsSchool } from './metrics.repository';
import {
  addMissingTotals,
  describeMetricsError,
  finalCutReference,
  selectSchools,
  type MetricRow,
  type MetricsRunMode,
} from './metrics.rules';

/** Las seis fichas de docs/indicators/. */
const METRICS = [
  studentsTotal,
  studentsByStatus,
  freshnessByLight,
  campaignParticipation,
  graduatesProgress,
  alumniOccupation,
];

/** Cómo le fue a cada colegio en una corrida. */
export interface MetricsSchoolReport {
  tenantId: string;
  name: string;
  ok: boolean;
  error?: string;
}

/** Resultado de una corrida de métricas. */
export interface MetricsRunReport {
  metricDate: string;
  schools: MetricsSchoolReport[];
  districtOk: boolean;
}

/** Ya hay un cálculo corriendo en este proceso. */
export class MetricsRunInProgressError extends Error {
  constructor() {
    super('Ya hay un cálculo de métricas en curso.');
    this.name = 'MetricsRunInProgressError';
  }
}

/** Calcula las métricas de los colegios y del distrito (HU-53). */
@Injectable()
export class MetricsRunner {
  private readonly logger = new Logger(MetricsRunner.name);
  private running = false;

  constructor(
    private readonly repository: MetricsRepository,
    private readonly tenants: TenantPrismaFactory,
    private readonly eligibility: EligibilityService,
  ) {}

  /** `true` mientras haya un cálculo corriendo en este proceso. */
  isRunning(): boolean {
    return this.running;
  }

  /**
   * Calcula un día, colegio por colegio, y al final el distrito. Si un colegio
   * falla se anota y se sigue con los demás; sus filas y su marca no cambian.
   * No rellena días pasados.
   * @param date Día de Bogotá, `YYYY-MM-DD` (normalmente hoy).
   * @param mode `all` calcula todos los colegios activos; `missing`, solo los
   *   que no tienen ese día.
   * @returns el resultado de cada colegio y del distrito.
   * @throws MetricsRunInProgressError si ya hay una corrida en este proceso.
   */
  async runForDate(date: string, mode: MetricsRunMode): Promise<MetricsRunReport> {
    // El candado se toma antes del primer await, así dos llamadas seguidas no entran las dos.
    if (this.running) throw new MetricsRunInProgressError();
    this.running = true;
    try {
      const schools = selectSchools(await this.repository.listActiveSchools(), date, mode);
      const reports: MetricsSchoolReport[] = [];
      for (const school of schools) reports.push(await this.runSchool(school, date));
      this.warnExcludedSchools(schools, reports, date);
      return { metricDate: date, schools: reports, districtOk: await this.runDistrict(date) };
    } finally {
      this.running = false;
    }
  }

  /**
   * El distrito suma lo que haya de cada colegio y no avisa a quien mira el
   * tablero, así que al menos queda escrito en el log quién faltó.
   */
  private warnExcludedSchools(
    schools: MetricsSchool[],
    reports: MetricsSchoolReport[],
    date: string,
  ): void {
    // Si la marca ya era del día, conserva sus filas anteriores y sí entra en la suma.
    const excluded = schools.filter(
      (school, index) => !reports[index]?.ok && school.lastMetricDate !== date,
    );
    if (excluded.length === 0) return;
    const names = excluded.map((school) => `${school.name} (${school.id})`).join(', ');
    this.logger.warn(`El distrito del ${date} se calcula sin estos colegios: ${names}`);
  }

  private async runSchool(school: MetricsSchool, date: string): Promise<MetricsSchoolReport> {
    const report = { tenantId: school.id, name: school.name };
    try {
      const rows = await this.computeSchool(school, date);
      await this.repository.replaceSchoolMetrics(school.id, date, rows);
      return { ...report, ok: true };
    } catch (error) {
      const description = describeMetricsError(error);
      this.logger.error(`Fallaron las métricas del colegio ${school.id}: ${description}`);
      return { ...report, ok: false, error: description };
    }
  }

  private async computeSchool(school: MetricsSchool, date: string): Promise<MetricRow[]> {
    const lastCut = await this.repository.findLastCutBefore(school.id, date);
    // Mediodía de Bogotá: así la edad se calcula con la fecha del corte.
    const atDate = new Date(`${date}T12:00:00-05:00`);
    const context: MetricContext = {
      metricDate: date,
      tenantId: school.id,
      referenceDate: finalCutReference(lastCut, date),
      districtCampaigns: await this.repository.listDistrictCampaigns(school),
      countEligible: (criteria) =>
        this.eligibility.countEligible(criteria, school.schemaName, atDate),
    };
    const db = this.tenants.forSchema(school.schemaName);
    const rows: MetricRow[] = [];
    // En serie a propósito: cada colegio tiene muy pocas conexiones en su pool.
    for (const metric of METRICS) rows.push(...(await metric(db, school.schemaName, context)));
    return addMissingTotals(rows);
  }

  private async runDistrict(date: string): Promise<boolean> {
    try {
      await this.repository.replaceDistrictMetrics(date);
      return true;
    } catch (error) {
      this.logger.error(`Fallaron las métricas del distrito: ${describeMetricsError(error)}`);
      return false;
    }
  }
}
