/** Eventos de seguridad que se cuentan para decidir si hay que avisar al equipo (HU-74). */
export type SecurityEventType =
  'LOGIN_FAILED' | 'CROSS_TENANT_DENIED' | 'SERVER_ERROR' | 'MAIL_FAILED';
