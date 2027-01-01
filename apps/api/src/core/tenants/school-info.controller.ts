import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role, type MySchool, type SchoolInfo } from '@nexoedu/shared';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { MySchoolDto, SchoolInfoDto } from './dto/school-info.dto';
import { UpdateSchoolContactDto } from './dto/update-school-contact.dto';
import { SchoolInfoService } from './school-info.service';

/** Datos del colegio de la sesión. Las rutas no reciben ids: el colegio sale de la membresía. */
@ApiTags('Mi institución')
@ApiBearerAuth()
@TenantScoped()
@Controller('school')
export class SchoolInfoController {
  constructor(private readonly schoolInfo: SchoolInfoService) {}

  /** El estudiante ve cómo contactar a su colegio; el admin ve además los datos oficiales. */
  @Get()
  @Roles(Role.STUDENT, Role.INSTITUTION_ADMIN)
  @ApiOperation({
    summary: 'Ver los datos de mi institución',
    description:
      '**Rol:** Administrador de la institución, Estudiante\n\nLa institución sale de la membresía. El administrador recibe además los datos oficiales. El estudiante debe haber aceptado la política. El superadmin solo entra con acceso contextual.',
  })
  @ApiOkResponse({
    type: SchoolInfoDto,
    description: 'El admin recibe además los campos de `MySchoolDto`.',
  })
  @ApiErrorResponses({
    403: 'Estudiantes que no han aceptado la política de su institución y superadmin.',
    404: 'La institución no existe.',
  })
  get(): Promise<SchoolInfo | MySchool> {
    return this.schoolInfo.get();
  }

  /** El admin mantiene al día cómo se contacta a su colegio (HU-99). */
  @Patch()
  @Roles(Role.INSTITUTION_ADMIN)
  @ApiOperation({
    summary: 'Actualizar los datos de contacto de mi institución',
    description:
      '**Rol:** Administrador de la institución\n\nSolo cambia los campos enviados; `null` borra el dato. Los cambios quedan auditados.',
  })
  @ApiOkResponse({ type: MySchoolDto })
  @ApiErrorResponses({
    400: 'Algún dato no es válido o no se puede editar.',
    403: 'Solo el admin de la institución.',
    404: 'La institución no existe.',
  })
  update(@Body() body: UpdateSchoolContactDto): Promise<MySchool> {
    return this.schoolInfo.updateContact(body);
  }
}
