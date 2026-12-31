import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ErrorCode,
  type ChangeHistoryItem,
  type CreateStudentRequest,
  type GraduateStudentsRequest,
  type GraduateStudentsResponse,
  type ListStudentsQuery,
  type PageResult,
  type StudentDetail,
  type StudentHistoryQuery,
  type StudentListItem,
  type UpdateStudentAcademicRequest,
  type UpdateStudentPersonalRequest,
} from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { AuditService } from '../../core/audit/audit.service';
import { CatalogService } from '../../core/catalogs/catalog.service';
import { splitGraduation } from './graduate.rules';
import { findStudentCreationErrors } from './student-creation.rules';
import { toStudentDetail, toStudentListItem } from './student-detail.mapper';
import { StudentHistoryService } from './student-history.service';
import { diffStudent } from './student-history.rules';
import { StudentIdentityService } from './student-identity.service';
import {
  ACTIVE_ELSEWHERE_MESSAGE,
  DATA_MISMATCH_MESSAGE,
  isReleased,
  isSamePerson,
  type ReleasedDocument,
} from './student-reenrollment.rules';
import { StudentInvitationsService } from './student-invitations.service';
import { freshnessToUpdatedAtRange, statusesToList } from './students-list.rules';
import {
  applyPersonalUpdate,
  EMAIL_LOCKED_MESSAGE,
  findPersonalUpdateErrors,
  isEmptyPersonalUpdate,
  PERSONAL_FIELDS,
  pickPersonalData,
} from './student-personal.rules';
import { StudentsRepository, type StudentDetailRow } from './students.repository';
import {
  ACADEMIC_FIELDS,
  applyAcademicUpdate,
  findAcademicUpdateErrors,
  isEmptyAcademicUpdate,
  pickAcademicData,
} from './student-update.rules';

// El contrato (§6.1) pide decir en details qué campo chocó, así el formulario
// del front puede marcar el input correcto sin interpretar el mensaje.
function studentConflict(
  field: 'documentNumber' | 'email',
  message = field === 'documentNumber'
    ? 'Ya existe un estudiante con ese documento.'
    : 'Ya existe una cuenta con ese correo.',
): ConflictException {
  const code =
    field === 'documentNumber' ? ErrorCode.STUDENT_DOCUMENT_TAKEN : ErrorCode.EMAIL_TAKEN;
  return new ConflictException({ code, message, details: [{ field, message }] });
}

// 404 y no 403 a propósito: así nadie puede adivinar qué ids existen en otros colegios.
function studentNotFound(): NotFoundException {
  return new NotFoundException({
    statusCode: 404,
    code: ErrorCode.NOT_FOUND,
    message: 'No encontramos ese estudiante.',
  });
}

// Los campos que mueve una graduación; son los que quedan en el historial.
const GRADUATION_FIELDS = ['status', 'graduatedAt'] as const;

function invalidUpdate(message: string, details: { field: string; message: string }[] = []) {
  return new BadRequestException({ code: ErrorCode.VALIDATION_FAILED, message, details });
}

/** Coordina el alta, la consulta y la edición de estudiantes del colegio actual. */
@Injectable()
export class StudentsService {
  constructor(
    private readonly repository: StudentsRepository,
    private readonly catalogs: CatalogService,
    private readonly identities: StudentIdentityService,
    private readonly audit: AuditService,
    private readonly invitations: StudentInvitationsService,
    private readonly changeHistory: StudentHistoryService,
  ) {}

  /**
   * Crea el estudiante en el colegio y luego intenta enviarle la invitación. Si el
   * documento es de un estudiante ya retirado, lo matricula con su mismo usuario.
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
    const taken = await this.identities.findTakenDocument(input.documentNumber);
    if (isReleased(taken)) return this.reenroll(input, taken);
    if (taken) {
      const isHere = taken.tenantId === RequestContext.getTenantOrThrow().id;
      throw studentConflict('documentNumber', isHere ? undefined : ACTIVE_ELSEWHERE_MESSAGE);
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
    return this.toDetail(result.student);
  }

  /**
   * Matricula a un estudiante retirado (de otro colegio o de este mismo) sin
   * duplicar su cuenta. Solo sigue si el documento es de la misma persona.
   */
  private async reenroll(
    input: CreateStudentRequest,
    taken: ReleasedDocument,
  ): Promise<StudentDetail> {
    if (!isSamePerson(taken.released, input)) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: DATA_MISMATCH_MESSAGE,
        details: [{ field: 'documentNumber', message: DATA_MISMATCH_MESSAGE }],
      });
    }
    // Puede traer el correo de su propia cuenta; lo que no puede es usar el de otra persona.
    const [emailOwner] = await this.identities.findTakenEmails([input.email]);
    if (emailOwner && emailOwner.userId !== taken.userId) throw studentConflict('email');

    const changedByUserId = RequestContext.getUserOrThrow().id;
    const result = await this.repository.reenroll(input, taken, changedByUserId);
    if ('conflict' in result) throw studentConflict(result.conflict);

    await this.audit.log({
      action: 'STUDENT_REENROLLED',
      entityType: 'student',
      entityId: result.student.id,
    });
    if (taken.released.pendingActivation) await this.invitations.sendAfterCreation(taken.userId);
    else await this.invitations.sendReenrolled(taken.released.accountEmail);
    return this.toDetail(result.student);
  }

  /**
   * Lista paginada y filtrada de los estudiantes del colegio del usuario.
   * No se audita: solo el detalle (HU-28).
   * @param query página, tamaño (máximo 100) y filtros, ya validados por el DTO.
   * @returns La página con el semáforo y si cada cuenta falta por activar.
   */
  async list(query: ListStudentsQuery): Promise<PageResult<StudentListItem>> {
    const { page, pageSize } = query;
    const now = new Date();
    // El estado de la cuenta vive en public y entre schemas no hay join. Por eso
    // pedimos los ids antes y filtramos con ellos: así el total y las páginas cuadran.
    const pendingActivation =
      query.pendingActivation === undefined
        ? undefined
        : {
            userIds: await this.identities.findPendingActivationUserIdsInSchool(
              RequestContext.getTenantOrThrow().id,
            ),
            include: query.pendingActivation,
          };
    const { items, total } = await this.repository.findPage(
      {
        search: query.search || undefined,
        grade: query.grade,
        statuses: statusesToList(query.status),
        updatedAt: query.freshness ? freshnessToUpdatedAtRange(query.freshness, now) : undefined,
        pendingActivation,
      },
      (page - 1) * pageSize,
      pageSize,
    );
    const pending = await this.identities.findPendingActivation(items.map((row) => row.userId));
    return {
      items: items.map((row) => toStudentListItem(row, pending.has(row.userId), now)),
      total,
      page,
      pageSize,
    };
  }

  /**
   * Detalle de un estudiante del colegio del usuario. Queda en la auditoría
   * porque son datos de un menor (Ley 1581).
   * @throws NotFoundException (404) si no existe o es de otro colegio. Es 404 y
   *   no 403 a propósito: así nadie puede adivinar qué ids existen en otros colegios.
   */
  async findOne(id: string): Promise<StudentDetail> {
    const student = await this.repository.findById(id);
    if (!student) throw studentNotFound();
    // Solo el id: nada personal en metadata.
    await this.audit.log({ action: 'STUDENT_VIEWED', entityType: 'student', entityId: id });
    return this.toDetail(student);
  }

  /**
   * Historial de cambios de un estudiante del colegio del usuario (HU-32).
   * @param id Estudiante del colegio.
   * @param query Página y tamaño, ya validados por el DTO.
   * @returns La página del historial, del cambio más reciente al más antiguo.
   * @throws NotFoundException (404) si no existe o es de otro colegio.
   */
  async history(id: string, query: StudentHistoryQuery): Promise<PageResult<ChangeHistoryItem>> {
    const student = await this.repository.findById(id);
    if (!student) throw studentNotFound();
    return this.changeHistory.list(id, query);
  }

  /**
   * Cambia los datos académicos de un estudiante del colegio (HU-29). El cambio
   * y su historial se guardan juntos; si nada cambió, no se escribe nada.
   * @param id Estudiante del colegio del usuario.
   * @param input Campos a cambiar (al menos uno).
   * @returns El detalle como quedó.
   * @throws BadRequestException (400) si no llega nada o se rompe una regla académica.
   * @throws NotFoundException (404) si no existe o es de otro colegio.
   */
  async updateAcademic(id: string, input: UpdateStudentAcademicRequest): Promise<StudentDetail> {
    if (isEmptyAcademicUpdate(input)) throw invalidUpdate('Envía al menos un dato para cambiar.');
    const student = await this.repository.findById(id);
    if (!student) throw studentNotFound();

    const details = findAcademicUpdateErrors(student, input);
    if (details.length > 0) throw invalidUpdate('Revisa los datos académicos.', details);
    if (input.gradeCode !== undefined)
      await this.catalogs.assertValid({ gradeCode: input.gradeCode });

    const before = pickAcademicData(student);
    const after = applyAcademicUpdate(before, input);
    const changes = diffStudent(before, after, ACADEMIC_FIELDS);
    // Si no cambió nada no tocamos la fila: así data_updated_at y el historial
    // solo se mueven con cambios reales (la misma regla de la carga masiva).
    if (changes.length === 0) return this.toDetail(student);

    const changedByUserId = RequestContext.getUserOrThrow().id;
    const updated = await this.repository.updateAcademic(id, after, (tx) =>
      this.changeHistory.recordChanges(tx, {
        studentId: id,
        before,
        after,
        fields: ACADEMIC_FIELDS,
        source: 'ADMIN_EDIT',
        changedByUserId,
      }),
    );
    // Solo los nombres de los campos: los valores viven en el historial, no en la auditoría.
    await this.audit.log({
      action: 'STUDENT_UPDATED',
      entityType: 'student',
      entityId: id,
      metadata: { fields: changes.map((change) => change.field) },
    });
    return this.toDetail(updated);
  }

  /**
   * Corrige los datos personales de un estudiante del colegio (HU-103). El cambio,
   * la cuenta en public y el historial se guardan juntos.
   * @param id Estudiante del colegio del usuario.
   * @param input Campos a corregir (al menos uno).
   * @returns El detalle como quedó.
   * @throws BadRequestException (400) si no llega nada, un dato no es válido, está
   *   retirado, o quieren cambiar el correo de una cuenta ya activada.
   * @throws NotFoundException (404) si no existe o es de otro colegio.
   * @throws ConflictException (409) si el documento o el correo son de otra persona.
   */
  async updatePersonal(id: string, input: UpdateStudentPersonalRequest): Promise<StudentDetail> {
    if (isEmptyPersonalUpdate(input)) throw invalidUpdate('Envía al menos un dato para cambiar.');
    const student = await this.repository.findById(id);
    if (!student) throw studentNotFound();
    if (student.withdrawnAt) {
      throw invalidUpdate('Está retirado de la institución y su ficha es solo de consulta.');
    }

    const before = pickPersonalData(student);
    const after = applyPersonalUpdate(before, input);
    const changed = diffStudent(before, after, PERSONAL_FIELDS).map(({ field }) => field);
    if (changed.length === 0) return this.toDetail(student);

    const details = findPersonalUpdateErrors(
      changed,
      after,
      await this.isPendingActivation(student.userId),
      new Date(),
    );
    if (details.length > 0) throw invalidUpdate('Revisa los datos personales.', details);
    const { localityId, neighborhoodId } = after;
    const newResidence = changed.includes('localityId') || changed.includes('neighborhoodId');
    await this.catalogs.assertValid({
      documentTypeCode: input.documentTypeCode,
      genderCode: input.genderCode,
      // Van juntos para comprobar que el barrio sea de la localidad.
      ...(newResidence ? { localityId, neighborhoodId } : {}),
    });

    const newDocument = changed.includes('documentNumber');
    const newEmail = changed.includes('email');
    if (newDocument && (await this.identities.findTakenDocument(after.documentNumber))) {
      throw studentConflict('documentNumber');
    }
    if (newEmail && (await this.identities.isEmailTaken(after.email))) {
      throw studentConflict('email');
    }

    const changedByUserId = RequestContext.getUserOrThrow().id;
    const result = await this.repository.updatePersonal(
      student,
      after,
      { document: newDocument || changed.includes('documentTypeCode'), email: newEmail },
      (tx) =>
        this.changeHistory.recordChanges(tx, {
          studentId: id,
          before,
          after,
          fields: PERSONAL_FIELDS,
          source: 'ADMIN_EDIT',
          changedByUserId,
        }),
    );
    if ('conflict' in result) {
      if (result.conflict !== 'emailLocked') throw studentConflict(result.conflict);
      throw invalidUpdate('Revisa los datos personales.', [
        { field: 'email', message: EMAIL_LOCKED_MESSAGE },
      ]);
    }

    // Solo los nombres de los campos: los valores viven en el historial, no en la auditoría.
    await this.audit.log({
      action: 'STUDENT_UPDATED',
      entityType: 'student',
      entityId: id,
      metadata: { fields: changed },
    });
    // La invitación anterior quedó anulada: va una nueva al correo corregido.
    if (newEmail) await this.invitations.sendAfterCreation(student.userId);
    return this.toDetail(result.student);
  }

  /**
   * Gradúa a los estudiantes que cumplan las reglas (HU-34) y dice por qué no
   * pasaron los demás. Los cambios y su historial se guardan juntos.
   * @param input Ids ya validados por el DTO.
   * @returns Cuántos se graduaron y los saltados con su motivo.
   * @throws ConflictException (409) si algún estudiante dejó de cumplir las reglas
   *   mientras se graduaba; en ese caso no se guarda nada.
   */
  async graduate(input: GraduateStudentsRequest): Promise<GraduateStudentsResponse> {
    const students = await this.repository.findForGraduation(input.studentIds);
    const { toGraduate, skipped } = splitGraduation(input.studentIds, students);
    if (toGraduate.length === 0) return { graduated: 0, skipped };

    const changedByUserId = RequestContext.getUserOrThrow().id;
    const graduatedAt = new Date();
    const graduated = await this.repository.graduate(toGraduate, graduatedAt, async (tx, count) => {
      // Lanzar aquí deshace la transacción: así el historial nunca dice que se
      // graduó alguien que no se actualizó. El admin solo tiene que reintentar.
      if (count !== toGraduate.length) {
        throw new ConflictException({
          code: ErrorCode.CONFLICT,
          message: 'Algunos estudiantes cambiaron mientras se graduaban. Intenta de nuevo.',
        });
      }
      // En orden y no con Promise.all: la transacción usa una sola conexión.
      for (const studentId of toGraduate) {
        await this.changeHistory.recordChanges(tx, {
          studentId,
          // Todos estaban ACTIVE: las reglas y el update no dejan pasar otro estado.
          before: { status: 'ACTIVE', graduatedAt: null },
          after: { status: 'ALUMNI', graduatedAt },
          fields: GRADUATION_FIELDS,
          source: 'ADMIN_EDIT',
          changedByUserId,
        });
      }
    });
    // Solo conteos: quiénes se graduaron ya queda en el historial de cada uno.
    await this.audit.log({
      action: 'STUDENTS_GRADUATED',
      entityType: 'student',
      metadata: { graduated, skipped: skipped.length },
    });
    return { graduated, skipped };
  }

  private async isPendingActivation(userId: string): Promise<boolean> {
    return (await this.identities.findPendingActivation([userId])).has(userId);
  }

  /** Arma el detalle; si la cuenta está activa se sabe en public, no en el colegio. */
  private async toDetail(row: StudentDetailRow): Promise<StudentDetail> {
    return toStudentDetail(row, await this.isPendingActivation(row.userId));
  }
}
