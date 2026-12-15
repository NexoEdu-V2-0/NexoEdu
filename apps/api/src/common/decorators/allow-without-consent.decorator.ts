import { SetMetadata } from '@nestjs/common';

export const ALLOW_WITHOUT_CONSENT_KEY = 'allowWithoutConsent';

/** Permite usar una ruta autenticada antes de aceptar la política vigente. */
export const AllowWithoutConsent = () => SetMetadata(ALLOW_WITHOUT_CONSENT_KEY, true);
