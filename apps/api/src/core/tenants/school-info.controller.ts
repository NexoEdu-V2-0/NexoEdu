import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role, type SchoolInfo } from '@nexoedu/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { SchoolInfoDto } from './dto/school-info.dto';
import { SchoolInfoService } from './school-info.service';

/** Datos del colegio del estudiante. La ruta no recibe ids: el colegio sale de la membresía. */
@ApiTags('Mi institución')
@ApiBearerAuth()
@TenantScoped()
@Controller('school')
export class SchoolInfoController {
  constructor(private readonly schoolInfo: SchoolInfoService) {}

  /** Datos de contacto para que el estudiante sepa cómo comunicarse con su colegio. */
  @Get()
  @Roles(Role.STUDENT)
  @ApiOperation({ summary: 'Ver los datos de contacto de mi colegio' })
  @ApiOkResponse({ type: SchoolInfoDto })
  @ApiForbiddenResponse({
    description: 'Solo estudiantes que ya aceptaron la política de su colegio.',
  })
  get(): Promise<SchoolInfo> {
    return this.schoolInfo.get();
  }
}
