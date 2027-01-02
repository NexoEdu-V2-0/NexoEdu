import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Put,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { Role, type MyCampaignDocument } from '@nexoedu/shared';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { SensitiveThrottle } from '../../common/throttle/throttle.decorators';
import { documentUpload, toDownload } from '../../infrastructure/storage/document-file';
import { MyCampaignDocumentDto } from './dto/campaign-document.dto';
import { MyCampaignDocumentsService } from './my-campaign-documents.service';

const fileBody = {
  schema: {
    type: 'object',
    required: ['file'],
    properties: { file: { type: 'string', format: 'binary' } },
  },
};

/** El documento de una campaña en la que el estudiante está inscrito (HU-114). */
@ApiTags('Mis campañas')
@ApiBearerAuth()
@Roles(Role.STUDENT)
@TenantScoped()
// Solo las institucionales tienen documento, por eso el origen va fijo en la ruta.
@Controller('me/campaigns/INSTITUTIONAL/:id/document')
export class MyCampaignDocumentsController {
  constructor(private readonly documents: MyCampaignDocumentsService) {}

  /** Descarga el PDF que dejó la institución. */
  @Get('file')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Descargar el documento de una campaña en la que estoy inscrito' })
  @ApiProduces('application/pdf')
  @ApiNotFoundResponse({ description: 'No está inscrito o la campaña no tiene documento.' })
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    return toDownload(await this.documents.download(user.id, id));
  }

  /** Sube el documento lleno o firmado. */
  @Put('submission')
  @SensitiveThrottle()
  @UseInterceptors(...documentUpload())
  @ApiOperation({ summary: 'Devolver el documento de una campaña (PDF o foto)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody(fileBody)
  @ApiOkResponse({ type: MyCampaignDocumentDto })
  @ApiConflictResponse({ description: 'Está en revisión, ya se aprobó o se venció la fecha.' })
  @ApiPayloadTooLargeResponse({ description: 'El archivo pasa de 5 MB.' })
  submit(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ): Promise<MyCampaignDocument> {
    return this.documents.submit(user.id, id, file);
  }

  /** Descarga lo que subió él mismo. */
  @Get('submission/file')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Descargar el documento que subí' })
  @ApiProduces('application/pdf', 'image/webp')
  @ApiNotFoundResponse({ description: 'No ha subido nada o el archivo ya se borró.' })
  async downloadOwn(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    return toDownload(await this.documents.downloadOwn(user.id, id));
  }
}
