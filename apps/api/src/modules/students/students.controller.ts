import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role, type PageResult } from '@nexoedu/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { ListStudentsQueryDto } from './dto/list-students-query.dto';
import { StudentPageDto, StudentSummaryDto } from './dto/student-summary.dto';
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
  constructor(private readonly students: StudentsService) {}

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
