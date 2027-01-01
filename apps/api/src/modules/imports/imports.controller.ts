import {
  BadRequestException,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiCreatedResponse,
  ApiAcceptedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import {
  ErrorCode,
  ImportStatus,
  Role,
  type ImportBatchDetail,
  type ImportBatchSummary,
  type PageResult,
  type RetryImportInvitationsResponse,
} from '@nexoedu/shared';
import { NoContextualAccess } from '../../common/decorators/no-contextual-access.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { SensitiveThrottle } from '../../common/throttle/throttle.decorators';
import { XLSX_CONTENT_TYPE } from '../../common/utils/xlsx-sheet';
import { loadImportsConfig } from '../../config/env';
import {
  ImportBatchDetailDto,
  ImportBatchPageDto,
  ImportBatchSummaryDto,
  RetryImportInvitationsDto,
  UploadImportDto,
} from './dto/import-batch.dto';
import { ListImportsQueryDto } from './dto/list-imports-query.dto';
import { TemplateQueryDto } from './dto/template-query.dto';
import { ImportFileTooLargeInterceptor } from './import-file-too-large.interceptor';
import { ImportsService, type UploadedImportFile } from './imports.service';

/** Un lote que el worker todavía está procesando se responde con 202 (aceptado). */
function acceptIfInProgress<T extends ImportBatchSummary>(batch: T, response: Response): T {
  if (batch.status === ImportStatus.VALIDATING || batch.status === ImportStatus.IMPORTING) {
    response.status(202);
  }
  return batch;
}

/** Carga masiva de estudiantes del colegio del administrador. */
@ApiTags('Cargas masivas')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Solo el administrador de una institución activa.' })
@Roles(Role.INSTITUTION_ADMIN)
@TenantScoped()
@Controller('imports')
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  /** Descarga la plantilla oficial en Excel o CSV. */
  @Get('template')
  @ApiOperation({ summary: 'Descargar la plantilla oficial de carga masiva (xlsx o csv)' })
  @ApiProduces(
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv; charset=utf-8',
  )
  @ApiOkResponse({ description: 'Archivo de la plantilla.' })
  @ApiBadRequestResponse({ description: 'Formato distinto de xlsx o csv.' })
  // Es una ruta con sesión: que ningún proxy ni navegador compartido guarde el archivo.
  @Header('Cache-Control', 'no-store')
  async template(@Query() query: TemplateQueryDto): Promise<StreamableFile> {
    const file = await this.imports.getTemplate(query.format);
    return new StreamableFile(file.buffer, {
      type: file.contentType,
      disposition: `attachment; filename="${file.fileName}"`,
    });
  }

  /** Sube el archivo y lo valida completo; deja un lote VALID o INVALID. */
  @Post()
  @SensitiveThrottle()
  // multer deja el archivo en memoria (sin `storage`): nunca se escribe en disco.
  @UseInterceptors(
    ImportFileTooLargeInterceptor,
    FileInterceptor('file', {
      limits: { fileSize: loadImportsConfig().maxFileMb * 1024 * 1024, files: 1 },
    }),
  )
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Subir y validar un archivo de carga masiva (xlsx o csv)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: UploadImportDto })
  @ApiCreatedResponse({ type: ImportBatchDetailDto, description: 'Sin Redis: VALID o INVALID.' })
  @ApiAcceptedResponse({ type: ImportBatchDetailDto, description: 'VALIDATING en la cola.' })
  @ApiBadRequestResponse({
    description:
      'VALIDATION_FAILED (sin archivo o vacío), FILE_TYPE_NOT_ALLOWED, IMPORT_INVALID_TEMPLATE o IMPORT_TOO_MANY_ROWS.',
  })
  @ApiPayloadTooLargeResponse({ description: 'IMPORT_FILE_TOO_LARGE: pasa de IMPORT_MAX_FILE_MB.' })
  async upload(
    @UploadedFile() file: UploadedImportFile | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ImportBatchDetail> {
    if (!file) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Falta el archivo. Súbelo en el campo "file".',
      });
    }
    return acceptIfInProgress(await this.imports.validateUpload(file), response);
  }

  /** Historial de cargas del colegio, la más reciente primero. */
  @Get()
  @ApiOperation({ summary: 'Listar las cargas masivas de la institución' })
  @ApiOkResponse({ type: ImportBatchPageDto })
  list(@Query() query: ListImportsQueryDto): Promise<PageResult<ImportBatchSummary>> {
    return this.imports.list(query);
  }

  /** Un lote con sus errores por fila. */
  @Get(':id')
  @ApiOperation({ summary: 'Consultar una carga masiva con sus errores' })
  @ApiOkResponse({ type: ImportBatchDetailDto })
  @ApiNotFoundResponse({ description: 'No existe o no es de esta institución.' })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<ImportBatchDetail> {
    return this.imports.getDetail(id);
  }

  /** Confirma un lote VALID: crea y actualiza estudiantes todo o nada. */
  @Post(':id/confirm')
  @HttpCode(200)
  @SensitiveThrottle()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Confirmar una carga masiva validada (todo o nada)' })
  @ApiOkResponse({ type: ImportBatchSummaryDto, description: 'Sin Redis: IMPORTED.' })
  @ApiAcceptedResponse({ type: ImportBatchSummaryDto, description: 'IMPORTING en la cola.' })
  @ApiNotFoundResponse({ description: 'No existe o no es de esta institución.' })
  @ApiConflictResponse({
    description:
      'IMPORT_NOT_CONFIRMABLE (el lote no está VALID) o CONFLICT (un documento o correo se registró después de validar; el lote queda FAILED).',
  })
  async confirm(
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ImportBatchSummary> {
    return acceptIfInProgress(await this.imports.confirm(id), response);
  }

  /** Vuelve a procesar un lote que falló por el worker o que perdió su trabajo. */
  @Post(':id/retry')
  @HttpCode(200)
  @SensitiveThrottle()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Reintentar una carga masiva que no terminó de procesarse' })
  @ApiOkResponse({ type: ImportBatchSummaryDto, description: 'Sin Redis: resultado final.' })
  @ApiAcceptedResponse({ type: ImportBatchSummaryDto, description: 'Encolada de nuevo.' })
  @ApiNotFoundResponse({ description: 'No existe o no es de esta institución.' })
  @ApiConflictResponse({
    description:
      'IMPORT_NOT_RETRYABLE (no hay nada que reintentar) o CONFLICT (sin Redis, un documento o correo se registró después de validar).',
  })
  async retry(
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ImportBatchSummary> {
    return acceptIfInProgress(await this.imports.retry(id), response);
  }

  /** Reenvía las invitaciones fallidas o perdidas de un lote. */
  @Post(':id/invitations/retry')
  @HttpCode(202)
  @SensitiveThrottle()
  @ApiOperation({ summary: 'Reintentar las invitaciones fallidas de una carga' })
  @ApiAcceptedResponse({ type: RetryImportInvitationsDto })
  @ApiNotFoundResponse({ description: 'No existe o no es de esta institución.' })
  @ApiConflictResponse({ description: 'IMPORT_NOT_RETRYABLE: el lote no está IMPORTED.' })
  retryInvitations(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RetryImportInvitationsResponse> {
    return this.imports.retryInvitations(id);
  }

  /** Reporte de errores del lote en Excel, para corregir el archivo. */
  @Get(':id/errors.xlsx')
  @SensitiveThrottle()
  @NoContextualAccess()
  @ApiOperation({ summary: 'Descargar en Excel los errores de una carga' })
  @ApiProduces(XLSX_CONTENT_TYPE)
  @ApiOkResponse({ description: 'Excel con fila, columna, código y mensaje.' })
  @ApiNotFoundResponse({ description: 'No existe o no es de esta institución.' })
  @Header('Cache-Control', 'no-store')
  async errorsXlsx(@Param('id', ParseUUIDPipe) id: string): Promise<StreamableFile> {
    const file = await this.imports.getErrorsXlsx(id);
    return new StreamableFile(file.content, {
      type: XLSX_CONTENT_TYPE,
      disposition: `attachment; filename="${file.fileName}"`,
    });
  }
}
