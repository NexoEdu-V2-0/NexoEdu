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
  ApiNoContentResponse,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiParam,
} from '@nestjs/swagger';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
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
@ApiErrorResponses({ 403: 'Tu rol no tiene permiso para esta acción.' })
@Roles(Role.INSTITUTION_ADMIN)
@TenantScoped()
@Controller('campaigns')
export class CampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  /** Crea una campaña en el colegio actual. */
  @Post()
  @SensitiveThrottle()
  @ApiOperation({
    summary: 'Crear una campaña institucional',
    description:
      '**Rol:** Administrador de la institución\n\nSe crea como borrador o activa. Máximo 20 campañas abiertas por institución. Queda auditado.',
  })
  @ApiCreatedResponse({ type: CampaignDetailDto })
  @ApiErrorResponses(
    {
      400: 'Hay datos inválidos en la campaña.',
      409: 'La institución ya tiene 20 campañas abiertas (CAMPAIGN_LIMIT_REACHED).',
    },
    { throttle: true },
  )
  create(@Body() input: CampaignInputDto) {
    return this.campaigns.createInstitutional(input);
  }

  /** Lista las campañas del propio colegio. */
  @Get()
  @ApiOperation({
    summary: 'Listar las campañas de la institución',
    description: '**Rol:** Administrador de la institución\n\n`search` busca en el título.',
  })
  @ApiOkResponse({ type: CampaignPageDto })
  list(@Query() query: CampaignQueryDto) {
    return this.campaigns.list(query);
  }

  /** Consulta el detalle de una campaña del colegio. */
  @Get(':id')
  @ApiOperation({
    summary: 'Consultar una campaña institucional',
    description:
      '**Rol:** Administrador de la institución\n\nSi no existe en esta institución responde 404.',
  })
  @ApiOkResponse({ type: CampaignDetailDto })
  @ApiParam({ name: 'id', description: 'Id de la campaña.', format: 'uuid' })
  @ApiErrorResponses({ 404: 'La campaña no existe en esta institución.' })
  find(@Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.find(id);
  }

  /** Edita, cierra, extiende o reabre una campaña del colegio. */
  @Patch(':id')
  @ApiOperation({
    summary: 'Editar una campaña institucional',
    description:
      '**Rol:** Administrador de la institución\n\nPara reabrir o extender se envía el nuevo `endsAt`. En Graduados solo se editan título, descripción y mensaje de correo. Queda auditado.',
  })
  @ApiBody({ type: CampaignPatchDto })
  @ApiOkResponse({ type: CampaignDetailDto })
  @ApiParam({ name: 'id', description: 'Id de la campaña.', format: 'uuid' })
  @ApiErrorResponses({
    400: 'Hay datos inválidos en la campaña.',
    404: 'La campaña no existe en esta institución.',
    409: 'CAMPAIGN_LIMIT_REACHED, CAMPAIGN_ALREADY_STARTED o SYSTEM_CAMPAIGN_LOCKED.',
  })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() input: unknown) {
    return this.campaigns.updateInstitutional(id, input);
  }

  /** Elimina un borrador que ya no se va a publicar. */
  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Descartar un borrador de campaña',
    description:
      '**Rol:** Administrador de la institución\n\nSolo borradores que nunca se publicaron; también borra su imagen. Queda auditado.',
  })
  @ApiNoContentResponse()
  @ApiParam({ name: 'id', description: 'Id de la campaña.', format: 'uuid' })
  @ApiErrorResponses({
    404: 'La campaña no existe en esta institución.',
    409: 'La campaña ya se publicó o es del sistema.',
  })
  discard(@Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.discard(id);
  }

  /** Cambia la imagen de la tarjeta de una campaña del colegio. */
  @Put(':id/image')
  @SensitiveThrottle()
  @UseInterceptors(...imageUpload())
  @ApiOperation({
    summary: 'Subir la imagen de una campaña institucional (JPG, PNG o WebP)',
    description:
      '**Rol:** Administrador de la institución\n\nReemplaza la imagen anterior. Queda auditado.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody(imageBody)
  @ApiOkResponse({ type: CampaignDetailDto })
  @ApiParam({ name: 'id', description: 'Id de la campaña.', format: 'uuid' })
  @ApiErrorResponses(
    {
      400: 'Falta la imagen o no es JPG, PNG ni WebP.',
      404: 'La campaña no existe en esta institución.',
      413: 'La imagen supera el máximo permitido.',
    },
    { throttle: true },
  )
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
@ApiErrorResponses({ 403: 'Tu rol no tiene permiso para esta acción.' })
@Roles(Role.SUPER_ADMIN)
@Controller('district-campaigns')
export class DistrictCampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  /** Crea una campaña para los colegios incluidos en su alcance. */
  @Post()
  @ApiOperation({
    summary: 'Crear una campaña distrital',
    description:
      '**Rol:** Superadmin\n\nEl alcance puede ser todas las instituciones, por localidad o por institución. Queda auditado.',
  })
  @ApiCreatedResponse({ type: CampaignDetailDto })
  @ApiErrorResponses({ 400: 'Hay datos inválidos en la campaña.' })
  create(@Body() input: DistrictCampaignInputDto) {
    return this.campaigns.createDistrict(input);
  }

  /** Lista las campañas distritales. */
  @Get()
  @ApiOperation({
    summary: 'Listar las campañas distritales',
    description: '**Rol:** Superadmin\n\n`search` busca en el título.',
  })
  @ApiOkResponse({ type: CampaignPageDto })
  list(@Query() query: CampaignQueryDto) {
    return this.campaigns.list(query, true);
  }

  /** Consulta una campaña distrital por su UUID. */
  @Get(':id')
  @ApiOperation({
    summary: 'Consultar una campaña distrital',
    description: '**Rol:** Superadmin\n\nIncluye el alcance de la campaña.',
  })
  @ApiOkResponse({ type: CampaignDetailDto })
  @ApiParam({ name: 'id', description: 'Id de la campaña distrital.', format: 'uuid' })
  @ApiErrorResponses({ 404: 'La campaña no existe.' })
  find(@Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.find(id, true);
  }

  /** Edita una campaña distrital, sujeto al bloqueo de alcance y criterios. */
  @Patch(':id')
  @ApiOperation({
    summary: 'Editar una campaña distrital',
    description:
      '**Rol:** Superadmin\n\nEl inicio, los criterios y el alcance se bloquean cuando la campaña inicia. Queda auditado.',
  })
  @ApiOkResponse({ type: CampaignDetailDto })
  @ApiParam({ name: 'id', description: 'Id de la campaña distrital.', format: 'uuid' })
  @ApiErrorResponses({
    400: 'Hay datos inválidos en la campaña.',
    404: 'La campaña no existe.',
    409: 'CAMPAIGN_ALREADY_STARTED: el inicio, los criterios o el alcance ya están bloqueados.',
  })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() input: DistrictCampaignPatchDto) {
    return this.campaigns.updateDistrict(id, input);
  }

  /** Elimina un borrador que ya no se va a publicar. */
  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Descartar un borrador de campaña distrital',
    description:
      '**Rol:** Superadmin\n\nSolo borradores que nunca se publicaron; también borra su imagen. Queda auditado.',
  })
  @ApiNoContentResponse()
  @ApiParam({ name: 'id', description: 'Id de la campaña distrital.', format: 'uuid' })
  @ApiErrorResponses({
    404: 'La campaña no existe.',
    409: 'La campaña ya se publicó o es del sistema.',
  })
  discard(@Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.discard(id, true);
  }

  /** Cambia la imagen de la tarjeta de una campaña distrital. */
  @Put(':id/image')
  @SensitiveThrottle()
  @UseInterceptors(...imageUpload())
  @ApiOperation({
    summary: 'Subir la imagen de una campaña distrital (JPG, PNG o WebP)',
    description: '**Rol:** Superadmin\n\nReemplaza la imagen anterior. Queda auditado.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody(imageBody)
  @ApiOkResponse({ type: CampaignDetailDto })
  @ApiParam({ name: 'id', description: 'Id de la campaña distrital.', format: 'uuid' })
  @ApiErrorResponses(
    {
      400: 'Falta la imagen o no es JPG, PNG ni WebP.',
      404: 'La campaña no existe.',
      413: 'La imagen supera el máximo permitido.',
    },
    { throttle: true },
  )
  updateImage(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() image: { buffer: Buffer } | undefined,
  ) {
    return this.campaigns.updateImage(id, image, true);
  }
}
