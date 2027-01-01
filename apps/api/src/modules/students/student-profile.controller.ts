import { Body, Controller, Get, Header, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
import { Role, type StudentDetail } from '@nexoedu/shared';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { OccupationDto } from './dto/occupation.dto';
import { StudentDetailDto } from './dto/student-detail.dto';
import { StudentProfileService } from './student-profile.service';

/** Perfil propio de estudiantes y egresados. */
@ApiTags('Estudiantes')
@ApiBearerAuth()
@ApiErrorResponses({
  403: 'Tu rol no tiene permiso para esta acción o no has aceptado la política vigente de la institución (CONSENT_REQUIRED).',
})
@Roles(Role.STUDENT)
@TenantScoped()
@Controller('me/student')
export class StudentProfileController {
  constructor(private readonly profile: StudentProfileService) {}

  /** Devuelve el perfil del usuario autenticado o 404 si no existe en su colegio. */
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Consultar mi perfil de estudiante',
    description: '**Rol:** Estudiante\n\nIncluye a los egresados. Solo devuelve el perfil propio.',
  })
  @ApiOkResponse({ type: StudentDetailDto })
  @ApiErrorResponses({ 404: 'El estudiante no tiene un perfil en su institución.' })
  getProfile(@CurrentUser() user: AuthenticatedUser): Promise<StudentDetail> {
    return this.profile.findOwnProfile(user.id);
  }

  /** Reemplaza la ocupación del egresado autenticado. */
  @Put('occupation')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Actualizar mi ocupación (solo egresados)',
    description:
      '**Rol:** Estudiante\n\nSolo egresados. El `status` decide qué datos se aceptan: estudio, trabajo, ambos o ninguno.',
  })
  @ApiOkResponse({ type: StudentDetailDto })
  @ApiErrorResponses({
    400: 'Datos inválidos, fecha futura, o lugar o fecha con NEITHER.',
    403: 'El estudiante no es egresado, o no ha aceptado la política vigente de la institución (CONSENT_REQUIRED).',
    404: 'El estudiante no tiene un perfil en su institución.',
  })
  updateOccupation(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: OccupationDto,
  ): Promise<StudentDetail> {
    return this.profile.updateOwnOccupation(user.id, body);
  }
}
