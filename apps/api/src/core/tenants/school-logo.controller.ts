import { Controller, Get, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Role, type SchoolLogo } from '@nexoedu/shared';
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
  @ApiOperation({ summary: 'Ver el logo de la institución' })
  @ApiOkResponse({ type: SchoolLogoDto })
  get(): Promise<SchoolLogo> {
    return this.logos.get();
  }

  /** Cambia el logo; solo el administrador de ese colegio. */
  @Put()
  @Roles(Role.INSTITUTION_ADMIN)
  @SensitiveThrottle()
  @UseInterceptors(...imageUpload())
  @ApiOperation({ summary: 'Subir el logo de la institución (JPG, PNG o WebP)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody(imageBody)
  @ApiOkResponse({ type: SchoolLogoDto })
  @ApiBadRequestResponse({ description: 'Falta la imagen o no es JPG, PNG ni WebP.' })
  @ApiPayloadTooLargeResponse({ description: 'La imagen supera el máximo permitido.' })
  @ApiForbiddenResponse({ description: 'Solo el administrador de la institución puede cambiarlo.' })
  update(@UploadedFile() image: { buffer: Buffer } | undefined): Promise<SchoolLogo> {
    return this.logos.update(image);
  }
}
