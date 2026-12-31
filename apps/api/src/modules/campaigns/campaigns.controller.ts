import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@nexoedu/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { SensitiveThrottle } from '../../common/throttle/throttle.decorators';
import { imageBody, imageUpload } from '../../infrastructure/storage/image-upload';
import { CampaignsService } from './campaigns.service';
import {
  CampaignDetailDto,
  CampaignInputDto,
  CampaignPageDto,
  CampaignPatchDto,
  CampaignQueryDto,
  DistrictCampaignInputDto,
  DistrictCampaignPatchDto,
} from './dto/campaign.dto';

/** Campañas del colegio de la sesión del administrador. */
@ApiTags('Campañas institucionales')
@ApiBearerAuth()
@Roles(Role.INSTITUTION_ADMIN)
@TenantScoped()
@Controller('campaigns')
export class CampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  /** Crea una campaña en el colegio actual. */
  @Post()
  @SensitiveThrottle()
  @ApiOperation({ summary: 'Crear una campaña institucional' })
  @ApiCreatedResponse({ type: CampaignDetailDto })
  create(@Body() input: CampaignInputDto) {
    return this.campaigns.createInstitutional(input);
  }

  /** Lista las campañas del propio colegio. */
  @Get()
  @ApiOperation({ summary: 'Listar las campañas de la institución' })
  @ApiOkResponse({ type: CampaignPageDto })
  list(@Query() query: CampaignQueryDto) {
    return this.campaigns.list(query);
  }

  /** Consulta el detalle de una campaña del colegio. */
  @Get(':id')
  @ApiOperation({ summary: 'Consultar una campaña institucional' })
  @ApiOkResponse({ type: CampaignDetailDto })
  @ApiNotFoundResponse({ description: 'La campaña no existe en esta institución.' })
  find(@Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.find(id);
  }

  /** Edita, cierra, extiende o reabre una campaña del colegio. */
  @Patch(':id')
  @ApiOperation({ summary: 'Editar una campaña institucional' })
  @ApiBody({ type: CampaignPatchDto })
  @ApiOkResponse({ type: CampaignDetailDto })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() input: unknown) {
    return this.campaigns.updateInstitutional(id, input);
  }

  /** Elimina un borrador que ya no se va a publicar. */
  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Descartar un borrador de campaña' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'La campaña no existe en esta institución.' })
  @ApiConflictResponse({ description: 'La campaña ya se publicó o es del sistema.' })
  discard(@Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.discard(id);
  }

  /** Cambia la imagen de la tarjeta de una campaña del colegio. */
  @Put(':id/image')
  @SensitiveThrottle()
  @UseInterceptors(...imageUpload())
  @ApiOperation({ summary: 'Subir la imagen de una campaña institucional (JPG, PNG o WebP)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody(imageBody)
  @ApiOkResponse({ type: CampaignDetailDto })
  @ApiBadRequestResponse({ description: 'Falta la imagen o no es JPG, PNG ni WebP.' })
  @ApiPayloadTooLargeResponse({ description: 'La imagen supera el máximo permitido.' })
  @ApiNotFoundResponse({ description: 'La campaña no existe en esta institución.' })
  updateImage(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() image: { buffer: Buffer } | undefined,
  ) {
    return this.campaigns.updateImage(id, image);
  }
}

/** Campañas que administra la Secretaría de Educación. */
@ApiTags('Campañas distritales')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN)
@Controller('district-campaigns')
export class DistrictCampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  /** Crea una campaña para los colegios incluidos en su alcance. */
  @Post()
  @ApiOperation({ summary: 'Crear una campaña distrital' })
  @ApiCreatedResponse({ type: CampaignDetailDto })
  create(@Body() input: DistrictCampaignInputDto) {
    return this.campaigns.createDistrict(input);
  }

  /** Lista las campañas distritales. */
  @Get()
  @ApiOperation({ summary: 'Listar las campañas distritales' })
  @ApiOkResponse({ type: CampaignPageDto })
  list(@Query() query: CampaignQueryDto) {
    return this.campaigns.list(query, true);
  }

  /** Consulta una campaña distrital por su UUID. */
  @Get(':id')
  @ApiOperation({ summary: 'Consultar una campaña distrital' })
  @ApiOkResponse({ type: CampaignDetailDto })
  find(@Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.find(id, true);
  }

  /** Edita una campaña distrital, sujeto al bloqueo de alcance y criterios. */
  @Patch(':id')
  @ApiOperation({ summary: 'Editar una campaña distrital' })
  @ApiOkResponse({ type: CampaignDetailDto })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() input: DistrictCampaignPatchDto) {
    return this.campaigns.updateDistrict(id, input);
  }

  /** Elimina un borrador que ya no se va a publicar. */
  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Descartar un borrador de campaña distrital' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'La campaña no existe.' })
  @ApiConflictResponse({ description: 'La campaña ya se publicó o es del sistema.' })
  discard(@Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.discard(id, true);
  }

  /** Cambia la imagen de la tarjeta de una campaña distrital. */
  @Put(':id/image')
  @SensitiveThrottle()
  @UseInterceptors(...imageUpload())
  @ApiOperation({ summary: 'Subir la imagen de una campaña distrital (JPG, PNG o WebP)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody(imageBody)
  @ApiOkResponse({ type: CampaignDetailDto })
  @ApiBadRequestResponse({ description: 'Falta la imagen o no es JPG, PNG ni WebP.' })
  @ApiPayloadTooLargeResponse({ description: 'La imagen supera el máximo permitido.' })
  @ApiNotFoundResponse({ description: 'La campaña no existe.' })
  updateImage(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() image: { buffer: Buffer } | undefined,
  ) {
    return this.campaigns.updateImage(id, image, true);
  }
}
