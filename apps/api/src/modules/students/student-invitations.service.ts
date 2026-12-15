import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ErrorCode } from '@nexoedu/shared';
import { AuditService } from '../../core/audit/audit.service';
import { ActivationService } from '../../core/auth/activation.service';
import { StudentsRepository } from './students.repository';

/** Coordina las invitaciones de estudiantes del colegio actual. */
@Injectable()
export class StudentInvitationsService {
  private readonly logger = new Logger(StudentInvitationsService.name);

  constructor(
    private readonly students: StudentsRepository,
    private readonly activation: ActivationService,
    private readonly audit: AuditService,
  ) {}

  /** Intenta invitar a la cuenta creada y registra el fallo para poder recuperar con reenvío. */
  async sendAfterCreation(userId: string): Promise<void> {
    try {
      await this.activation.resendStudentInvitation(userId);
    } catch {
      // El alta ya se confirmó. El administrador puede solicitar un nuevo enlace.
      this.logger.error('No se pudo completar la invitación de un estudiante recién creado.');
      await this.audit
        .log({
          action: 'MAIL_FAILED',
          entityType: 'mail',
          metadata: { template: 'STUDENT_INVITATION' },
        })
        .catch(() => this.logger.error('No se pudo registrar el fallo de la invitación.'));
    }
  }

  /** Busca el estudiante dentro del colegio o lanza 404 antes de solicitar el reenvío. */
  async resend(id: string): Promise<void> {
    const userId = await this.students.findUserId(id);
    if (!userId) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'No encontramos ese estudiante.',
      });
    }
    await this.activation.resendStudentInvitation(userId);
  }
}
