import { Controller, Get, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role, type SchoolLogo } from '@nexoedu/shared';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
import { AllowWithoutConsent } from '../../common/decorators/allow-without-consent.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { SensitiveThrottle } from '../../common/throttle/throttle.decorators';
import { imageBody, imageUpload } from '../../infrastructure/storage/image-upload';
import { SchoolLogoDto } from './dto/school-logo.dto';
import { SchoolLogoService } from './school-logo.service';

/** Logo del colegio de la sesión. La ruta no recibe ids: el colegio sale de la membresía. */
@ApiTags('Logo de la institución')
@ApiBearerAuth()
@TenantScoped()
@Controller('school/logo')
export class SchoolLogoController {
  constructor(private readonly logos: SchoolLogoService) {}

  /** Logo para las pantallas del colegio. */
  @Get()
  @Roles(Role.INSTITUTION_ADMIN, Role.STUDENT)
  // Las pantallas lo piden desde antes de que el estudiante acepte la política.
  @AllowWithoutConsent()
  @ApiOperation({
    summary: 'Ver el logo de la institución',
    description:
      '**Rol:** Administrador de la institución, Estudiante\n\nDevuelve una URL firmada o `null`. El estudiante puede verlo aunque no haya aceptado la política. El superadmin solo entra con acceso contextual.',
  })
  @ApiOkResponse({ type: SchoolLogoDto })
  @ApiErrorResponses({ 403: 'Tu rol no tiene permiso para esta acción.' })
  get(): Promise<SchoolLogo> {
    return this.logos.get();
  }

  /** Cambia el logo; solo el administrador de ese colegio. */
  @Put()
  @Roles(Role.INSTITUTION_ADMIN)
  @SensitiveThrottle()
  @UseInterceptors(...imageUpload())
  @ApiOperation({
    summary: 'Subir el logo de la institución (JPG, PNG o WebP)',
    description:
      '**Rol:** Administrador de la institución\n\nLa imagen se guarda en WebP, sin metadatos y de máximo 512 px por lado, y reemplaza al logo anterior. Queda auditado.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody(imageBody)
  @ApiOkResponse({ type: SchoolLogoDto })
  @ApiErrorResponses(
    {
      400: 'Falta la imagen o no es JPG, PNG ni WebP.',
      403: 'Solo el administrador de la institución puede cambiarlo.',
      413: 'La imagen supera el máximo permitido.',
    },
    { throttle: true },
  )
  update(@UploadedFile() image: { buffer: Buffer } | undefined): Promise<SchoolLogo> {
    return this.logos.update(image);
  }
}
