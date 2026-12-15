import { Controller, Get, Header } from '@nestjs/common';
import {
  ApiBearerAuth,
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
import { StudentDetailDto } from './dto/student-detail.dto';
import { StudentProfileService } from './student-profile.service';

/** Consulta del perfil propio de estudiantes y egresados. */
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
  @ApiNotFoundResponse({ description: 'El estudiante no tiene un perfil en su colegio.' })
  getProfile(@CurrentUser() user: AuthenticatedUser): Promise<StudentDetail> {
    return this.profile.findOwnProfile(user.id);
  }
}
