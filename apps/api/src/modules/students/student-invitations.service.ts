import { Injectable, NotFoundException } from '@nestjs/common';
import { ErrorCode } from '@nexoedu/shared';
import { ActivationService } from '../../core/auth/activation.service';
import { StudentsRepository } from './students.repository';

/** Coordina el reenvío de invitaciones de estudiantes del colegio actual. */
@Injectable()
export class StudentInvitationsService {
  constructor(
    private readonly students: StudentsRepository,
    private readonly activation: ActivationService,
  ) {}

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
