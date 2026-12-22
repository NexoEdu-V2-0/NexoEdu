import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiNoContentResponse,
  ApiGoneResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  Role,
  type GraduateStudentsResponse,
  type PageResult,
  type StudentDetail,
  type StudentListItem,
} from '@nexoedu/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { CreateStudentDto } from './dto/create-student.dto';
import { GraduateStudentsDto, GraduateStudentsResponseDto } from './dto/graduate-students.dto';
import { ListStudentsQueryDto } from './dto/list-students-query.dto';
import { StudentDetailDto } from './dto/student-detail.dto';
import { UpdateStudentAcademicDto } from './dto/update-student-academic.dto';
import { StudentPageDto } from './dto/student-list-item.dto';
import { SensitiveThrottle } from '../../common/throttle/throttle.decorators';
import { StudentInvitationsService } from './student-invitations.service';
import { StudentsService } from './students.service';

/** Estudiantes del colegio del administrador que hace la petición. */
@ApiTags('Estudiantes')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Solo el administrador de un colegio activo.' })
@Roles(Role.INSTITUTION_ADMIN)
@TenantScoped()
@Controller('students')
export class StudentsController {
  constructor(
    private readonly students: StudentsService,
    private readonly invitations: StudentInvitationsService,
  ) {}

  /** Crea un estudiante en el colegio del administrador e intenta invitarlo. */
  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Crear un estudiante en el colegio' })
  @ApiCreatedResponse({ type: StudentDetailDto })
  @ApiBadRequestResponse({ description: 'Los datos del estudiante no son válidos.' })
  @ApiConflictResponse({ description: 'El documento o el correo ya están registrados.' })
  create(@Body() input: CreateStudentDto): Promise<StudentDetail> {
    return this.students.create(input);
  }

  /** Pasa a egresados a los estudiantes de grado 11 marcados por graduarse (HU-34). */
  @Post('graduate')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Graduar estudiantes de grado 11',
    description:
      'Solo pasan los activos de grado 11 marcados por graduarse; los demás vuelven en skipped con el motivo.',
  })
  @ApiOkResponse({ type: GraduateStudentsResponseDto })
  @ApiBadRequestResponse({ description: 'La lista de estudiantes no es válida.' })
  @ApiConflictResponse({ description: 'Algún estudiante cambió mientras se graduaba.' })
  graduate(@Body() input: GraduateStudentsDto): Promise<GraduateStudentsResponse> {
    return this.students.graduate(input);
  }

  /** Reenvía la invitación de un estudiante pendiente del propio colegio. */
  @Post(':id/resend-invitation')
  @HttpCode(204)
  @SensitiveThrottle()
  @ApiOperation({ summary: 'Reenviar la invitación de un estudiante' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'No existe o no es de este colegio.' })
  @ApiGoneResponse({ description: 'La cuenta ya no está pendiente de activación.' })
  resendInvitation(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.invitations.resend(id);
  }

  /** Lista paginada y filtrada de los estudiantes del colegio. */
  @Get()
  @ApiOperation({
    summary: 'Listar estudiantes del colegio',
    description: 'Búsqueda y filtros en el servidor. Egresados al final y luego por apellidos.',
  })
  @ApiOkResponse({ type: StudentPageDto })
  @ApiBadRequestResponse({ description: 'Algún filtro no es válido o no existe.' })
  list(@Query() query: ListStudentsQueryDto): Promise<PageResult<StudentListItem>> {
    return this.students.list(query);
  }

  /** Detalle de un estudiante del colegio. */
  @Get(':id')
  @ApiOperation({ summary: 'Consultar el detalle de un estudiante del colegio' })
  @ApiOkResponse({ type: StudentDetailDto })
  @ApiNotFoundResponse({ description: 'No existe o no es de este colegio.' })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<StudentDetail> {
    return this.students.findOne(id);
  }

  /** Cambia los datos académicos de un estudiante del colegio. */
  @Patch(':id')
  @ApiOperation({
    summary: 'Editar los datos académicos de un estudiante',
    description:
      'Grado, estado (solo activo ↔ inactivo), grupo y marca de graduación. Cada cambio queda en el historial.',
  })
  @ApiOkResponse({ type: StudentDetailDto })
  @ApiBadRequestResponse({
    description: 'No llegó ningún cambio, un dato no es válido o se intentó cambiar el colegio.',
  })
  @ApiNotFoundResponse({ description: 'No existe o no es de este colegio.' })
  updateAcademic(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateStudentAcademicDto,
  ): Promise<StudentDetail> {
    return this.students.updateAcademic(id, input);
  }
}
