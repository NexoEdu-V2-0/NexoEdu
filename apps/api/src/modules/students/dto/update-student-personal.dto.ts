import { PartialType, PickType } from '@nestjs/swagger';
import type { UpdateStudentPersonalRequest } from '@nexoedu/shared';
import { CreateStudentDto } from './create-student.dto';

/**
 * Correcciones de `PATCH /students/:id/personal-data` (HU-103). Usa las mismas
 * validaciones del alta, pero cada campo es opcional.
 */
export class UpdateStudentPersonalDto
  extends PartialType(
    PickType(CreateStudentDto, [
      'documentTypeCode',
      'documentNumber',
      'firstNames',
      'lastNames',
      'birthDate',
      'genderCode',
      'email',
      'phone',
      'address',
      'localityId',
      'neighborhoodId',
    ] as const),
    // Sin esto un null se saltaría las validaciones, y estos datos no se pueden borrar.
    { skipNullProperties: false },
  )
  implements UpdateStudentPersonalRequest {}
