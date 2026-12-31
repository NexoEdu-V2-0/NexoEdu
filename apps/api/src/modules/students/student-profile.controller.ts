import { Body, Controller, Get, Header, Put } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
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
@Roles(Role.STUDENT)
@TenantScoped()
@Controller('me/student')
export class StudentProfileController {
  constructor(private readonly profile: StudentProfileService) {}

  /** Devuelve el perfil del usuario autenticado o 404 si no existe en su colegio. */
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Consultar mi perfil de estudiante' })
  @ApiOkResponse({ type: StudentDetailDto })
  @ApiNotFoundResponse({ description: 'El estudiante no tiene un perfil en su institución.' })
  getProfile(@CurrentUser() user: AuthenticatedUser): Promise<StudentDetail> {
    return this.profile.findOwnProfile(user.id);
  }

  /** Reemplaza la ocupación del egresado autenticado. */
  @Put('occupation')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Actualizar mi ocupación (solo egresados)' })
  @ApiOkResponse({ type: StudentDetailDto })
  @ApiBadRequestResponse({
    description: 'Datos inválidos, fecha futura, o lugar o fecha con NEITHER.',
  })
  @ApiForbiddenResponse({ description: 'El estudiante no es egresado.' })
  @ApiNotFoundResponse({ description: 'El estudiante no tiene un perfil en su institución.' })
  updateOccupation(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: OccupationDto,
  ): Promise<StudentDetail> {
    return this.profile.updateOwnOccupation(user.id, body);
  }
}
