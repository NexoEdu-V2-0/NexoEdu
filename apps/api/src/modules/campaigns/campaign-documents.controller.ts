import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiConsumes,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { Role, type CampaignDetail, type CampaignDocumentReview } from '@nexoedu/shared';
import { NoContextualAccess } from '../../common/decorators/no-contextual-access.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { SensitiveThrottle } from '../../common/throttle/throttle.decorators';
import { documentUpload, toDownload } from '../../infrastructure/storage/document-file';
import { CampaignDocumentsService } from './campaign-documents.service';
import {
  CampaignDocumentInputDto,
  CampaignDocumentQueryDto,
  CampaignDocumentReviewDto,
  ReviewCampaignDocumentDto,
} from './dto/campaign-document.dto';
import { CampaignDetailDto } from './dto/campaign.dto';

/**
 * Documento de una campaña del colegio y lo que devuelven sus estudiantes (HU-114).
 * Es solo entre la institución y ellos: el superadmin no entra ni en modo soporte.
 */
@ApiTags('Campañas institucionales')
@ApiBearerAuth()
@Roles(Role.INSTITUTION_ADMIN)
@TenantScoped()
@NoContextualAccess()
@Controller('campaigns/:id/document')
export class CampaignDocumentsController {
  constructor(private readonly documents: CampaignDocumentsService) {}

  /** Pone o cambia el documento. Sin archivo, conserva el que ya tenía. */
  @Put()
  @SensitiveThrottle()
  @UseInterceptors(...documentUpload())
  @ApiOperation({ summary: 'Poner o cambiar el documento de una campaña (PDF)' })
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ type: CampaignDetailDto })
  @ApiNotFoundResponse({ description: 'La campaña no existe en esta institución.' })
  @ApiConflictResponse({ description: 'Ya hay estudiantes que lo devolvieron, o es Graduados.' })
  @ApiPayloadTooLargeResponse({ description: 'El archivo pasa de 5 MB.' })
  save(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: CampaignDocumentInputDto,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ): Promise<CampaignDetail> {
    return this.documents.save(id, input, file);
  }

  /** Quita el documento, si nadie lo ha devuelto. */
  @Delete()
  @HttpCode(204)
  @ApiOperation({ summary: 'Quitar el documento de una campaña' })
  @ApiNoContentResponse()
  @ApiConflictResponse({ description: 'Ya hay estudiantes que lo devolvieron.' })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.documents.remove(id);
  }

  /** Descarga el PDF que dejó la institución. */
  @Get('file')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Descargar el documento de una campaña' })
  @ApiProduces('application/pdf')
  async download(@Param('id', ParseUUIDPipe) id: string): Promise<StreamableFile> {
    return toDownload(await this.documents.download(id));
  }

  /** Inscritos y en qué va el documento de cada uno. */
  @Get('submissions')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Ver quién devolvió el documento de una campaña' })
  @ApiOkResponse({ type: CampaignDocumentReviewDto })
  list(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: CampaignDocumentQueryDto,
  ): Promise<CampaignDocumentReview> {
    return this.documents.list(id, query);
  }

  /** Descarga lo que subió un estudiante; queda en la auditoría. */
  @Get('submissions/:studentId/file')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Descargar el documento que devolvió un estudiante' })
  @ApiProduces('application/pdf', 'image/webp')
  @ApiNotFoundResponse({ description: 'No lo ha devuelto, o el archivo ya se borró.' })
  async downloadSubmission(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ): Promise<StreamableFile> {
    return toDownload(await this.documents.downloadSubmission(id, studentId));
  }

  /** Aprueba el documento o lo devuelve con un motivo. */
  @Post('submissions/:studentId/review')
  @HttpCode(204)
  @ApiOperation({ summary: 'Aprobar o devolver el documento de un estudiante' })
  @ApiNoContentResponse()
  @ApiConflictResponse({ description: 'El documento ya cambió de estado.' })
  review(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Body() input: ReviewCampaignDocumentDto,
  ): Promise<void> {
    return this.documents.review(id, studentId, input);
  }
}
