import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ErrorCode,
  ExitRequestStatus,
  StudentStatus,
  type CreateExitRequest,
  type ExitRequestItem,
  type ExitRequestKind,
  type ListExitRequestsQuery,
  type MyExitRequestItem,
  type MyExitRequestsResponse,
  type PageResult,
  type RejectExitRequest,
  type WithdrawStudentRequest,
} from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { AuditService } from '../../core/audit/audit.service';
import { CatalogService } from '../../core/catalogs/catalog.service';
import { TenantContextService } from '../../tenant-platform/tenant-context.service';
import { PublicIdentityWriter } from '../students/public-identity.writer';
import { StudentHistoryService } from '../students/student-history.service';
import { ExitRequestNotifier } from './exit-request-notifier';
import { ExitRequestsRepository, type ExitRequestTransaction } from './exit-requests.repository';
import {
  findGuardianProblem,
  findWithdrawalProblem,
  requiresGuardian,
  toExitRequest,
  toMembershipEndReason,
  toMyExitRequest,
  type WithdrawableStudent,
} from './exit-requests.rules';

function notFound(message: string): NotFoundException {
  return new NotFoundException({ code: ErrorCode.NOT_FOUND, message });
}

const requestNotFound = () => notFound('No encontramos esa solicitud.');

function alreadyOpen(message: string): ConflictException {
  return new ConflictException({ code: ErrorCode.EXIT_REQUEST_ALREADY_OPEN, message });
}

function notPending(): ConflictException {
  return new ConflictException({
    code: ErrorCode.EXIT_REQUEST_NOT_PENDING,
    message: 'Esta solicitud ya se respondió o se canceló.',
  });
}

function notWithdrawable(message: string): ConflictException {
  return new ConflictException({ code: ErrorCode.STUDENT_NOT_WITHDRAWABLE, message });
}

/**
 * Trámites de traslado y retiro (ADR 0017). El estudiante lo pide y el colegio
 * responde, o el colegio lo retira directamente. En los dos casos el retiro es el
 * mismo: `withdraw` hace todos los cambios en una sola transacción.
 */
@Injectable()
export class ExitRequestsService {
  constructor(
    private readonly repository: ExitRequestsRepository,
    private readonly identities: PublicIdentityWriter,
    private readonly history: StudentHistoryService,
    private readonly catalogs: CatalogService,
    private readonly notifier: ExitRequestNotifier,
    private readonly audit: AuditService,
    private readonly tenantContext: TenantContextService,
  ) {}

  /**
   * Solicitudes del estudiante de la sesión y si puede enviar otra.
   * @throws NotFoundException (404) si la cuenta no tiene perfil en su colegio.
   */
  async listOwn(): Promise<MyExitRequestsResponse> {
    const student = await this.requireOwnStudent();
    const hasPending = student.exitRequests.some(
      ({ status }) => status === ExitRequestStatus.PENDING,
    );
    return {
      canRequest: student.status === StudentStatus.ACTIVE && !hasPending,
      requiresGuardian: requiresGuardian(student.birthDate, new Date()),
      items: student.exitRequests.map(toMyExitRequest),
    };
  }

  /**
   * Envía una solicitud. El estudiante sigue activo hasta que el colegio la acepte.
   * @param input Trámite, motivo y, si es menor, los datos del acudiente.
   * @throws BadRequestException (400) si falta o sobra el acudiente, o su tipo de documento no existe.
   * @throws ConflictException (409) si no está activo o ya tiene una solicitud pendiente.
   */
  async create(input: CreateExitRequest): Promise<MyExitRequestItem> {
    const student = await this.requireOwnStudent();
    if (student.status !== StudentStatus.ACTIVE) {
      throw notWithdrawable('Solo un estudiante activo puede pedir su traslado o retiro.');
    }
    const problem = findGuardianProblem(requiresGuardian(student.birthDate, new Date()), input);
    if (problem) {
      throw new BadRequestException({ code: ErrorCode.VALIDATION_FAILED, message: problem });
    }
    const { kind, reason, guardian } = input;
    if (guardian) {
      await this.catalogs.assertValid({ documentTypeCode: guardian.documentTypeCode });
    }

    const request = await this.repository.createPending({
      studentId: student.id,
      kind,
      reason,
      guardianFullName: guardian?.fullName.trim(),
      guardianDocumentType: guardian?.documentTypeCode,
      guardianDocumentNumber: guardian?.documentNumber,
      guardianRelationship: guardian?.relationship.trim(),
    });
    if (!request) throw alreadyOpen('Ya tienes una solicitud pendiente de respuesta.');

    // Solo el tipo de trámite: el motivo es del estudiante y no va en la auditoría.
    await this.audit.log({
      action: 'EXIT_REQUEST_CREATED',
      entityType: 'exit_request',
      entityId: request.id,
      metadata: { kind },
    });
    await this.notifier.onCreated();
    return toMyExitRequest(request);
  }

  /**
   * Cancela una solicitud propia que sigue pendiente.
   * @throws NotFoundException (404) si no existe o es de otro estudiante.
   * @throws ConflictException (409) si el colegio ya la respondió o ya estaba cancelada.
   */
  async cancel(id: string): Promise<void> {
    const student = await this.requireOwnStudent();
    if (!student.exitRequests.some((request) => request.id === id)) throw requestNotFound();
    const closed = await this.repository.close(
      { id, studentId: student.id },
      {
        status: ExitRequestStatus.CANCELLED,
        closedByUserId: RequestContext.getUserOrThrow().id,
        closedAt: new Date(),
      },
    );
    if (!closed) throw notPending();
    await this.audit.log({
      action: 'EXIT_REQUEST_CANCELLED',
      entityType: 'exit_request',
      entityId: id,
    });
  }

  /** Página de solicitudes del colegio, con las pendientes primero. */
  async list(query: ListExitRequestsQuery): Promise<PageResult<ExitRequestItem>> {
    const { page, pageSize, status } = query;
    const { items, total } = await this.repository.findPage(
      status,
      (page - 1) * pageSize,
      pageSize,
    );
    return { items: items.map(toExitRequest), total, page, pageSize };
  }

  /**
   * Acepta una solicitud y retira al estudiante.
   * @throws NotFoundException (404) si no existe o es de otro colegio.
   * @throws ConflictException (409) si ya se respondió o el estudiante ya no se puede retirar.
   */
  async accept(id: string): Promise<void> {
    const request = await this.repository.findById(id);
    if (!request) throw requestNotFound();
    if (request.status !== ExitRequestStatus.PENDING) throw notPending();
    const student = await this.requireWithdrawable(request.studentId);

    const adminId = RequestContext.getUserOrThrow().id;
    const now = new Date();
    await this.repository.transaction(async (tx) => {
      const closed = await this.repository.close(
        { id },
        { status: ExitRequestStatus.ACCEPTED, closedByUserId: adminId, closedAt: now },
        tx,
      );
      if (!closed) throw notPending();
      await this.withdraw(tx, student, request.kind, adminId, now);
    });
    await this.afterWithdrawal(student, request.kind);
  }

  /**
   * Rechaza una solicitud. El estudiante sigue activo y puede enviar otra.
   * @param input Respuesta que leerá el estudiante.
   * @throws NotFoundException (404) si no existe o es de otro colegio.
   * @throws ConflictException (409) si ya se respondió o se canceló.
   */
  async reject(id: string, input: RejectExitRequest): Promise<void> {
    const request = await this.repository.findById(id);
    if (!request) throw requestNotFound();
    const closed = await this.repository.close(
      { id },
      {
        status: ExitRequestStatus.REJECTED,
        closedByUserId: RequestContext.getUserOrThrow().id,
        closedAt: new Date(),
        decisionNote: input.note,
      },
    );
    if (!closed) throw notPending();
    await this.audit.log({
      action: 'EXIT_REQUEST_REJECTED',
      entityType: 'exit_request',
      entityId: id,
    });
    await this.notifier.onRejected(request.student.userId, input.note);
  }

  /**
   * Retira a un estudiante sin solicitud previa, por ejemplo si la familia fue al colegio.
   * @throws NotFoundException (404) si no existe o es de otro colegio.
   * @throws ConflictException (409) si ya está retirado, es egresado o tiene una solicitud
   *   pendiente: esa se responde primero, para no dejarla abierta.
   */
  async withdrawDirectly(studentId: string, input: WithdrawStudentRequest): Promise<void> {
    const student = await this.requireWithdrawable(studentId);
    if (await this.repository.hasPending(studentId)) {
      throw alreadyOpen(
        'Este estudiante tiene una solicitud pendiente. Respóndela en Traslados y retiros.',
      );
    }
    const { kind, reason } = input;
    const adminId = RequestContext.getUserOrThrow().id;
    const now = new Date();
    await this.repository.transaction(async (tx) => {
      await this.repository.createDirect(
        tx,
        { studentId, kind, reason, closedByUserId: adminId },
        now,
      );
      await this.withdraw(tx, student, kind, adminId, now);
    });
    await this.afterWithdrawal(student, kind);
  }

  /**
   * Los cambios de un retiro: el estudiante queda inactivo con su historial y pierde
   * el acceso. Lanzar un error aquí deshace la transacción completa.
   */
  private async withdraw(
    tx: ExitRequestTransaction,
    student: WithdrawableStudent & { id: string; userId: string },
    kind: ExitRequestKind,
    changedByUserId: string,
    now: Date,
  ): Promise<void> {
    const marked = await this.repository.markWithdrawn(tx, student.id, now);
    const closed =
      marked &&
      (await this.identities.closeStudentIdentity(tx, student.userId, toMembershipEndReason(kind)));
    if (!closed) {
      throw notWithdrawable('El estudiante cambió mientras lo retirabas. Revisa su ficha.');
    }
    await this.history.recordChanges(tx, {
      studentId: student.id,
      before: { status: student.status, withdrawnAt: null },
      after: { status: StudentStatus.INACTIVE, withdrawnAt: now },
      fields: ['status', 'withdrawnAt'],
      source: 'ADMIN_EDIT',
      changedByUserId,
    });
  }

  private async afterWithdrawal(
    student: { id: string; userId: string },
    kind: ExitRequestKind,
  ): Promise<void> {
    this.tenantContext.forget(student.userId);
    await this.audit.log({
      action: 'STUDENT_WITHDRAWN',
      entityType: 'student',
      entityId: student.id,
      metadata: { kind },
    });
    await this.notifier.onWithdrawn(student.userId);
  }

  private async requireOwnStudent() {
    const student = await this.repository.findOwn(RequestContext.getUserOrThrow().id);
    if (!student) throw notFound('No encontramos tu perfil de estudiante.');
    return student;
  }

  private async requireWithdrawable(studentId: string) {
    const student = await this.repository.findStudent(studentId);
    if (!student) throw notFound('No encontramos ese estudiante.');
    const problem = findWithdrawalProblem(student);
    if (problem) throw notWithdrawable(problem);
    return student;
  }
}
