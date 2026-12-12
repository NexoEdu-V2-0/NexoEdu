import { Injectable, NotFoundException } from '@nestjs/common';
import { ErrorCode, type PageResult } from '@nexoedu/shared';
import { StudentsRepository } from './students.repository';
import type { StudentSummary } from './students.types';

/**
 * Consulta de estudiantes del colegio (HU-20, mínimo). En S2 Daniel y José lo
 * amplían con alta, edición, filtros y búsqueda (HU-27 a HU-29).
 */
@Injectable()
export class StudentsService {
  constructor(private readonly repository: StudentsRepository) {}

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
