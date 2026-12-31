import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ConsentGivenBy,
  ErrorCode,
  type ConsentRequest,
  type ConsentStatus,
  type CurrentConsentPolicy,
} from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { AuditService } from '../../core/audit/audit.service';
import { isMinorOn } from '../../core/auth/activation.rules';
import { CatalogService } from '../../core/catalogs/catalog.service';
import { ConsentsRepository } from './consents.repository';

// Versión del texto base que la migración tenant pone en cada colegio
// (20261215155222_add_student_consents). Mientras siga vigente, el colegio no
// ha publicado su propia política y el admin ve el aviso "Texto base sin revisar".
const BASE_POLICY_VERSION = 'base-2026-12';

const bogotaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Gestiona las versiones y el consentimiento del estudiante autenticado. */
@Injectable()
export class ConsentsService {
  constructor(
    private readonly repository: ConsentsRepository,
    private readonly catalog: CatalogService,
    private readonly audit: AuditService,
  ) {}

  /** Indica si falta una aceptación vigente para la cuenta y el schema resueltos por la API. */
  async mustConsent(userId: string): Promise<boolean> {
    const student = await this.repository.studentConsent(userId);
    return !student || this.lacksConsent(student);
  }

  /** Devuelve la política vigente del colegio. Lanza 404 si aún no se publicó. */
  async currentPolicy(): Promise<CurrentConsentPolicy> {
    return this.toPolicy(await this.requirePolicy());
  }

  /** Publica una versión nueva y registra el evento de auditoría del administrador. */
  async publish(content: string): Promise<CurrentConsentPolicy> {
    const policy = await this.repository.publish(
      randomUUID(),
      content,
      RequestContext.getUserOrThrow().id,
    );
    await this.audit.log({
      action: 'CONSENT_POLICY_UPDATED',
      entityType: 'consent_policy',
      entityId: policy.version,
    });
    return this.toPolicy(policy);
  }

  /** Devuelve el estado de consentimiento propio. Lanza 404 si no existe el perfil. */
  async status(): Promise<ConsentStatus> {
    const student = await this.requireStudent();
    return {
      mustConsent: this.lacksConsent(student),
      requiresGuardianConsent: this.isMinor(student.birthDate),
    };
  }

  /** Registra la aceptación. Lanza 400 si quien autoriza no corresponde a la edad del estudiante. */
  async accept(input: ConsentRequest, userAgent?: string): Promise<ConsentStatus> {
    const policy = await this.requirePolicy();
    const student = await this.requireStudent();
    const minor = this.isMinor(student.birthDate);
    const { givenBy, guardian } = input;
    if (
      (minor && (givenBy !== ConsentGivenBy.GUARDIAN || !guardian)) ||
      (!minor && (givenBy !== ConsentGivenBy.STUDENT || guardian))
    ) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: minor
          ? 'El acudiente debe autorizar e indicar sus datos.'
          : 'El estudiante debe autorizar con sus propios datos.',
      });
    }
    if (guardian) await this.catalog.assertValid({ documentTypeCode: guardian.documentTypeCode });

    const { ip } = RequestContext.get();
    const id = await this.repository.insert({
      studentId: student.id,
      userId: RequestContext.getUserOrThrow().id,
      policyVersion: policy.version,
      givenBy,
      guardianFullName: guardian?.fullName.trim(),
      guardianDocumentType: guardian?.documentTypeCode,
      guardianDocumentNumber: guardian?.documentNumber,
      guardianRelationship: guardian?.relationship.trim(),
      ip: isIP(ip) ? ip : null,
      userAgent,
    });
    await this.audit.log({ action: 'CONSENT_GIVEN', entityType: 'consent_record', entityId: id });
    return this.status();
  }

  private async requireStudent() {
    const user = RequestContext.getUserOrThrow();
    const student = await this.repository.studentConsent(user.id);
    if (!student) throw new NotFoundException();
    return student;
  }

  private async requirePolicy() {
    const policy = await this.repository.currentPolicy();
    if (!policy) throw new NotFoundException();
    return policy;
  }

  private toPolicy({
    version,
    content,
    publishedAt,
  }: {
    version: string;
    content: string;
    publishedAt: Date;
  }): CurrentConsentPolicy {
    return {
      version,
      content,
      publishedAt: publishedAt.toISOString(),
      isBaseText: version === BASE_POLICY_VERSION,
    };
  }

  /**
   * Si es menor solo vale la autorización del acudiente. Puede tener la suya propia
   * si autorizó como mayor de edad y después le corrigieron la fecha de nacimiento.
   */
  private lacksConsent(student: {
    birthDate: Date;
    consentRecords: { givenBy: ConsentGivenBy }[];
  }): boolean {
    const minor = this.isMinor(student.birthDate);
    return !student.consentRecords.some(
      ({ givenBy }) => !minor || givenBy === ConsentGivenBy.GUARDIAN,
    );
  }

  private isMinor(birthDate: Date): boolean {
    return isMinorOn(birthDate.toISOString().slice(0, 10), bogotaDate.format(new Date()));
  }
}
