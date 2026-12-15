import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ErrorCode,
  type CreateStudentRequest,
  type PageResult,
  type StudentDetail,
} from '@nexoedu/shared';
import { AuditService } from '../../core/audit/audit.service';
import { CatalogService } from '../../core/catalogs/catalog.service';
import { findStudentCreationErrors } from './student-creation.rules';
import { toStudentDetail } from './student-detail.mapper';
import { StudentIdentityService } from './student-identity.service';
import { StudentInvitationsService } from './student-invitations.service';
import { StudentsRepository } from './students.repository';
import type { StudentSummary } from './students.types';

// El contrato (§6.1) pide decir en details qué campo chocó, así el formulario
// del front puede marcar el input correcto sin interpretar el mensaje.
function studentConflict(field: 'documentNumber' | 'email'): ConflictException {
  const message =
    field === 'documentNumber'
      ? 'Ya existe un estudiante con ese documento.'
      : 'Ya existe una cuenta con ese correo.';
  const code =
    field === 'documentNumber' ? ErrorCode.STUDENT_DOCUMENT_TAKEN : ErrorCode.EMAIL_TAKEN;
  return new ConflictException({ code, message, details: [{ field, message }] });
}

/** Coordina el alta y la consulta de estudiantes del colegio actual. */
@Injectable()
export class StudentsService {
  constructor(
    private readonly repository: StudentsRepository,
    private readonly catalogs: CatalogService,
    private readonly identities: StudentIdentityService,
    private readonly audit: AuditService,
    private readonly invitations: StudentInvitationsService,
  ) {}

  /**
   * Crea el estudiante en el colegio y luego intenta enviarle la invitación.
   * @param input Datos validados en formato por el DTO.
   * @returns El detalle público del estudiante creado.
   * @throws 400 si la edad, el grado o los catálogos no son válidos y 409 por duplicados.
   */
  async create(input: CreateStudentRequest): Promise<StudentDetail> {
    const details = findStudentCreationErrors(input, new Date());
    if (details.length > 0) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Revisa los datos del estudiante.',
        details,
      });
    }
    await this.catalogs.assertValid(input);
    if (await this.identities.isDocumentTaken(input.documentNumber)) {
      throw studentConflict('documentNumber');
    }
    if (await this.identities.isEmailTaken(input.email)) throw studentConflict('email');

    const result = await this.repository.create(input);
    if ('conflict' in result) throw studentConflict(result.conflict);

    await this.audit.log({
      action: 'STUDENT_CREATED',
      entityType: 'student',
      entityId: result.student.id,
    });
    await this.invitations.sendAfterCreation(result.userId);
    return toStudentDetail(result.student);
  }

  /**
   * Lista paginada de los estudiantes del colegio del usuario.
   * @param page página, desde 1.
   * @param pageSize tamaño (máximo 100, lo valida el DTO).
   */
  async list(page: number, pageSize: number): Promise<PageResult<StudentSummary>> {
    const { items, total } = await this.repository.findPage((page - 1) * pageSize, pageSize);
    return { items, total, page, pageSize };
  }

  /**
   * Un estudiante del colegio del usuario.
   * @throws NotFoundException (404) si no existe o es de otro colegio. Es 404 y
   *   no 403 a propósito: así nadie puede adivinar qué ids existen en otros colegios.
   */
  async findOne(id: string): Promise<StudentSummary> {
    const student = await this.repository.findById(id);
    if (!student) {
      throw new NotFoundException({
        statusCode: 404,
        code: ErrorCode.NOT_FOUND,
        message: 'No encontramos ese estudiante.',
      });
    }
    return student;
  }
}
