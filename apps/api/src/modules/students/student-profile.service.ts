import { Injectable, NotFoundException } from '@nestjs/common';
import { ErrorCode, getFreshnessLight, type StudentDetail } from '@nexoedu/shared';
import { AuditService } from '../../core/audit/audit.service';
import { StudentsRepository } from './students.repository';

/** Prepara el perfil que puede consultar un estudiante desde su propia cuenta. */
@Injectable()
export class StudentProfileService {
  constructor(
    private readonly students: StudentsRepository,
    private readonly audit: AuditService,
  ) {}

  /**
   * Devuelve el perfil propio con su semáforo de vigencia.
   * @param userId Usuario autenticado extraído del contexto de la petición.
   * @throws NotFoundException si no tiene perfil en su colegio.
   */
  async findOwnProfile(userId: string): Promise<StudentDetail> {
    const profile = await this.students.findProfileByUserId(userId);
    if (!profile) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'No encontramos tu perfil de estudiante.',
      });
    }

    const { birthDate, graduatedAt, dataUpdatedAt, ...details } = profile;
    await this.audit.log({
      action: 'STUDENT_PROFILE_VIEWED',
      entityType: 'student',
      entityId: profile.id,
    });
    return {
      ...details,
      birthDate: birthDate.toISOString().slice(0, 10),
      graduatedAt: graduatedAt?.toISOString() ?? null,
      dataUpdatedAt: dataUpdatedAt?.toISOString() ?? null,
      freshness: getFreshnessLight(dataUpdatedAt, new Date()),
    };
  }
}
