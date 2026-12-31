import { PickType } from '@nestjs/swagger';
import type { UpdateSchoolContactRequest } from '@nexoedu/shared';
import { UpdateTenantDto } from './update-tenant.dto';

/**
 * Cuerpo de `PATCH /school` (HU-99). Toma las mismas validaciones de la edición
 * del superadmin, para que haya una sola regla por dato. Si llega otro campo
 * (nombre, DANE, barrio…), `forbidNonWhitelisted` responde 400.
 */
export class UpdateSchoolContactDto
  extends PickType(UpdateTenantDto, [
    'principalName',
    'address',
    'phone',
    'email',
    'website',
  ] as const)
  implements UpdateSchoolContactRequest {}
