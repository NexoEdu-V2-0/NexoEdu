import { MiddlewareConsumer, Module, type NestModule, RequestMethod } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import cookieParser from 'cookie-parser';
import { ConsentsModule } from '../../modules/consents/consents.module';
import { loadAuthConfig } from '../../config/env';
import { CorePrismaModule } from '../prisma/core-prisma.module';
import { UsersRepository } from '../users/users.repository';
import { ActivationStudentRepository } from './activation-student.repository';
import { ActivationService } from './activation.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { MfaRepository } from './mfa.repository';
import { MfaService } from './mfa.service';
import { OneTimeTokenRepository } from './one-time-token.repository';
import { OneTimeTokenService } from './one-time-token.service';
import { PasswordHasher } from './password-hasher';
import { PasswordRepository } from './password.repository';
import { PasswordService } from './password.service';
import { RefreshTokenRepository } from './refresh-token.repository';
import { SessionStudentRepository } from './session-student.repository';
import { TokenService } from './token.service';

/** Registra la autenticación de Core y el lector de la cookie de renovación. */
@Module({
  imports: [
    CorePrismaModule,
    ConsentsModule,
    JwtModule.registerAsync({
      useFactory: () => {
        const config = loadAuthConfig();
        return {
          secret: config.jwtAccessSecret,
          signOptions: {
            algorithm: 'HS256',
            issuer: config.jwtIssuer,
            audience: config.jwtAudience,
            expiresIn: config.jwtAccessTtlSeconds,
          },
          verifyOptions: {
            algorithms: ['HS256'],
            issuer: config.jwtIssuer,
            audience: config.jwtAudience,
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    ActivationService,
    ActivationStudentRepository,
    SessionStudentRepository,
    PasswordHasher,
    PasswordRepository,
    PasswordService,
    RefreshTokenRepository,
    TokenService,
    UsersRepository,
    OneTimeTokenService,
    OneTimeTokenRepository,
    MfaService,
    MfaRepository,
  ],
  exports: [AuthService, ActivationService, PasswordHasher, TokenService, OneTimeTokenService],
})
export class AuthModule implements NestModule {
  /** Lee la cookie en la ruta que renueva la sesión. */
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(cookieParser()).forRoutes({ path: 'auth/refresh', method: RequestMethod.POST });
  }
}
