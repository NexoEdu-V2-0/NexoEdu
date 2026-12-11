import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ONE_MINUTE_MS } from './throttle.decorators';

/** Peticiones por minuto que acepta cualquier endpoint desde una misma IP. */
export const GLOBAL_LIMIT_PER_MINUTE = 100;

/**
 * Límite de peticiones para toda la API (HU-12).
 *
 * Registra el ThrottlerGuard como guard global, así que es el primero de la
 * cadena (Throttler → JwtAuth → Roles → Tenant → Consent, AGENTS.md §7).
 * Los endpoints que necesitan un límite más estricto usan `@LoginThrottle()`
 * o `@SensitiveThrottle()`.
 *
 * El conteo vive en memoria del proceso: con una sola instancia de la API
 * (Render Free, Alcaldía) alcanza. Si un día hay varias, hay que llevarlo a Redis.
 */
@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: ONE_MINUTE_MS, limit: GLOBAL_LIMIT_PER_MINUTE }])],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppThrottleModule {}
