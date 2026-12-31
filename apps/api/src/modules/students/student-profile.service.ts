import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ErrorCode,
  StudentStatus,
  type OccupationRequest,
  type StudentDetail,
} from '@nexoedu/shared';
import { AuditService } from '../../core/audit/audit.service';
import {
  applyOccupation,
  findOccupationErrors,
  OCCUPATION_FIELDS,
  occupationToday,
} from './occupation.rules';
import { toStudentDetail } from './student-detail.mapper';
import { StudentHistoryService } from './student-history.service';
import { diffStudent } from './student-history.rules';
import { StudentsRepository } from './students.repository';

function profileNotFound(): NotFoundException {
  return new NotFoundException({
    code: ErrorCode.NOT_FOUND,
    message: 'No encontramos tu perfil de estudiante.',
  });
}

/** Lo que un estudiante puede ver y cambiar de su perfil desde su propia cuenta. */
@Injectable()
export class StudentProfileService {
  constructor(
    private readonly students: StudentsRepository,
    private readonly audit: AuditService,
    private readonly history: StudentHistoryService,
  ) {}

  /**
   * Devuelve el perfil propio con su semáforo de vigencia.
   * @param userId Usuario autenticado extraído del contexto de la petición.
   * @throws NotFoundException si no tiene perfil en su colegio.
   */
  async findOwnProfile(userId: string): Promise<StudentDetail> {
    const profile = await this.students.findProfileByUserId(userId);
    if (!profile) throw profileNotFound();

    await this.audit.log({
      action: 'STUDENT_PROFILE_VIEWED',
      entityType: 'student',
      entityId: profile.id,
    });
    // Si está viendo su perfil, su cuenta ya está activa.
    return toStudentDetail(profile, false);
  }

  /**
   * Reemplaza la ocupación que reporta un egresado (HU-35). El cambio y su
   * historial se guardan juntos; si nada cambió, no se escribe ni se audita.
   * @param userId Usuario autenticado extraído del contexto de la petición.
   * @param input Ocupación ya validada en formato por el DTO.
   * @returns El detalle como quedó.
   * @throws NotFoundException (404) si no tiene perfil en su colegio.
   * @throws ForbiddenException (403) si todavía no es egresado.
   * @throws BadRequestException (400) si manda datos con `NEITHER` o una fecha futura.
   */
  async updateOwnOccupation(userId: string, input: OccupationRequest): Promise<StudentDetail> {
    const profile = await this.students.findProfileByUserId(userId);
    if (!profile) throw profileNotFound();
    if (profile.status !== StudentStatus.ALUMNI) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Solo los egresados pueden reportar su ocupación.',
      });
    }
    const details = findOccupationErrors(input, occupationToday(new Date()));
    if (details.length > 0) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Revisa los datos de tu ocupación.',
        details,
      });
    }

    const after = applyOccupation(input);
    const changes = diffStudent(profile, { ...profile, ...after }, OCCUPATION_FIELDS);
    // Igual que en HU-29: sin cambios reales no se mueve data_updated_at.
    if (changes.length === 0) return toStudentDetail(profile, false);

    const updated = await this.students.updateOccupation(profile.id, after, (tx) =>
      this.history.recordChanges(tx, {
        studentId: profile.id,
        before: profile,
        after: { ...profile, ...after },
        fields: OCCUPATION_FIELDS,
        source: 'STUDENT_PROFILE',
        changedByUserId: userId,
      }),
    );
    // Solo los nombres de los campos: los valores viven en el historial, no en la auditoría.
    await this.audit.log({
      action: 'STUDENT_UPDATED',
      entityType: 'student',
      entityId: profile.id,
      metadata: { fields: changes.map((change) => change.field) },
    });
    return toStudentDetail(updated, false);
  }
}
