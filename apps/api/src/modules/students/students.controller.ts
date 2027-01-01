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
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiParam,
} from '@nestjs/swagger';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
import {
  Role,
  type ChangeHistoryItem,
  type GraduateStudentsResponse,
  type PageResult,
  type StudentDetail,
  type StudentListItem,
} from '@nexoedu/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { ChangeHistoryPageDto } from './dto/change-history-item.dto';
import { CreateStudentDto } from './dto/create-student.dto';
import { GraduateStudentsDto, GraduateStudentsResponseDto } from './dto/graduate-students.dto';
import { ListStudentsQueryDto } from './dto/list-students-query.dto';
import { StudentDetailDto } from './dto/student-detail.dto';
import { StudentHistoryQueryDto } from './dto/student-history-query.dto';
import { UpdateStudentAcademicDto } from './dto/update-student-academic.dto';
import { UpdateStudentPersonalDto } from './dto/update-student-personal.dto';
import { StudentPageDto } from './dto/student-list-item.dto';
import { SensitiveThrottle } from '../../common/throttle/throttle.decorators';
import { StudentInvitationsService } from './student-invitations.service';
import { StudentsService } from './students.service';

/** Estudiantes del colegio del administrador que hace la petición. */
@ApiTags('Estudiantes')
@ApiBearerAuth()
@ApiErrorResponses({ 403: 'Solo el administrador de una institución activa.' })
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
  @ApiOperation({
    summary: 'Crear un estudiante en la institución',
    description:
      '**Rol:** Administrador de la institución\n\nDespués del alta intenta enviar la invitación; si el envío falla, el estudiante queda creado y se puede reenviar.',
  })
  @ApiCreatedResponse({ type: StudentDetailDto })
  @ApiErrorResponses({
    400: 'Los datos del estudiante no son válidos.',
    409: 'El documento o el correo ya están registrados.',
  })
  create(@Body() input: CreateStudentDto): Promise<StudentDetail> {
    return this.students.create(input);
  }

  /** Pasa a egresados a los estudiantes de grado 11 marcados por graduarse (HU-34). */
  @Post('graduate')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Graduar estudiantes de grado 11',
    description:
      '**Rol:** Administrador de la institución\n\nSolo pasan los activos de grado 11 marcados por graduarse; los demás vuelven en skipped con el motivo. Máximo 500 estudiantes por petición (`MAX_GRADUATE_BATCH`).',
  })
  @ApiOkResponse({ type: GraduateStudentsResponseDto })
  @ApiErrorResponses({
    400: 'La lista de estudiantes no es válida.',
    409: 'Algún estudiante cambió mientras se graduaba.',
  })
  graduate(@Body() input: GraduateStudentsDto): Promise<GraduateStudentsResponse> {
    return this.students.graduate(input);
  }

  /** Reenvía la invitación de un estudiante pendiente del propio colegio. */
  @Post(':id/resend-invitation')
  @HttpCode(204)
  @SensitiveThrottle()
  @ApiOperation({
    summary: 'Reenviar la invitación de un estudiante',
    description:
      '**Rol:** Administrador de la institución\n\nSolo para cuentas pendientes de activación.',
  })
  @ApiNoContentResponse()
  @ApiParam({ name: 'id', description: 'Id del estudiante.', format: 'uuid' })
  @ApiErrorResponses(
    {
      404: 'No existe o no es de esta institución.',
      410: 'La cuenta ya no está pendiente de activación.',
    },
    { throttle: true },
  )
  resendInvitation(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.invitations.resend(id);
  }

  /** Lista paginada y filtrada de los estudiantes del colegio. */
  @Get()
  @ApiOperation({
    summary: 'Listar estudiantes de la institución',
    description:
      '**Rol:** Administrador de la institución\n\nBúsqueda y filtros en el servidor. Egresados al final y luego por apellidos. La lista no incluye correo, teléfono ni fecha de nacimiento.',
  })
  @ApiOkResponse({ type: StudentPageDto })
  @ApiErrorResponses({ 400: 'Algún filtro no es válido o no existe.' })
  list(@Query() query: ListStudentsQueryDto): Promise<PageResult<StudentListItem>> {
    return this.students.list(query);
  }

  /** Historial de cambios de un estudiante del colegio (HU-32). */
  @Get(':id/history')
  @ApiOperation({
    summary: 'Consultar el historial de cambios de un estudiante',
    description:
      '**Rol:** Administrador de la institución\n\nDel cambio más reciente al más antiguo.',
  })
  @ApiOkResponse({ type: ChangeHistoryPageDto })
  @ApiParam({ name: 'id', description: 'Id del estudiante.', format: 'uuid' })
  @ApiErrorResponses({
    400: 'El id o la paginación no son válidos.',
    404: 'No existe o no es de esta institución.',
  })
  history(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: StudentHistoryQueryDto,
  ): Promise<PageResult<ChangeHistoryItem>> {
    return this.students.history(id, query);
  }

  /** Detalle de un estudiante del colegio. */
  @Get(':id')
  @ApiOperation({
    summary: 'Consultar el detalle de un estudiante de la institución',
    description: '**Rol:** Administrador de la institución\n\nLa consulta queda auditada.',
  })
  @ApiOkResponse({ type: StudentDetailDto })
  @ApiParam({ name: 'id', description: 'Id del estudiante.', format: 'uuid' })
  @ApiErrorResponses({ 404: 'No existe o no es de esta institución.' })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<StudentDetail> {
    return this.students.findOne(id);
  }

  /** Cambia los datos académicos de un estudiante del colegio. */
  @Patch(':id/personal-data')
  @ApiOperation({
    summary: 'Corregir los datos personales de un estudiante',
    description:
      '**Rol:** Administrador de la institución\n\nDocumento, nombres, nacimiento, género, contacto y residencia. El correo solo cambia si la cuenta no se ha activado, y entonces se envía otra invitación. Cada cambio queda en el historial.',
  })
  @ApiOkResponse({ type: StudentDetailDto })
  @ApiParam({ name: 'id', description: 'Id del estudiante.', format: 'uuid' })
  @ApiErrorResponses({
    400: 'No llegó ningún cambio, un dato no es válido, está retirado o la cuenta ya está activada y quieren cambiar el correo.',
    404: 'No existe o no es de esta institución.',
    409: 'El documento o el correo son de otra persona.',
  })
  updatePersonal(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateStudentPersonalDto,
  ): Promise<StudentDetail> {
    return this.students.updatePersonal(id, input);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Editar los datos académicos de un estudiante',
    description:
      '**Rol:** Administrador de la institución\n\nGrado, estado (solo activo ↔ inactivo), grupo y marca de graduación. Cada cambio queda en el historial.',
  })
  @ApiOkResponse({ type: StudentDetailDto })
  @ApiParam({ name: 'id', description: 'Id del estudiante.', format: 'uuid' })
  @ApiErrorResponses({
    400: 'No llegó ningún cambio, un dato no es válido o se intentó cambiar la institución.',
    404: 'No existe o no es de esta institución.',
  })
  updateAcademic(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateStudentAcademicDto,
  ): Promise<StudentDetail> {
    return this.students.updateAcademic(id, input);
  }
}
