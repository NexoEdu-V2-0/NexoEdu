import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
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
import { Role, type PageResult, type StudentDetail } from '@nexoedu/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { CreateStudentDto } from './dto/create-student.dto';
import { ListStudentsQueryDto } from './dto/list-students-query.dto';
import { StudentDetailDto } from './dto/student-detail.dto';
import { StudentPageDto, StudentSummaryDto } from './dto/student-summary.dto';
import { SensitiveThrottle } from '../../common/throttle/throttle.decorators';
import { StudentInvitationsService } from './student-invitations.service';
import { StudentsService } from './students.service';
import type { StudentSummary } from './students.types';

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

  /** Lista paginada de los estudiantes del colegio. */
  @Get()
  @ApiOperation({ summary: 'Listar estudiantes del colegio' })
  @ApiOkResponse({ type: StudentPageDto })
  list(@Query() query: ListStudentsQueryDto): Promise<PageResult<StudentSummary>> {
    return this.students.list(query.page, query.pageSize);
  }

  /** Un estudiante del colegio. */
  @Get(':id')
  @ApiOperation({ summary: 'Consultar un estudiante del colegio' })
  @ApiOkResponse({ type: StudentSummaryDto })
  @ApiNotFoundResponse({ description: 'No existe o no es de este colegio.' })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<StudentSummary> {
    return this.students.findOne(id);
  }
}
