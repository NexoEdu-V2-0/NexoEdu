import { randomUUID } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@nexoedu/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TokenService } from './token.service';

const secret = 'token-service-unit-test-secret-local-only';
const jwt = new JwtService({
  secret,
  signOptions: { issuer: 'nexoedu-api', audience: 'nexoedu-web', expiresIn: 900 },
  verifyOptions: { issuer: 'nexoedu-api', audience: 'nexoedu-web' },
});
let tokens: TokenService;

beforeAll(() => {
  vi.stubEnv('JWT_ACCESS_SECRET', secret);
  vi.stubEnv('JWT_ISSUER', 'nexoedu-api');
  vi.stubEnv('JWT_AUDIENCE', 'nexoedu-web');
  tokens = new TokenService(jwt);
});
afterAll(() => vi.unstubAllEnvs());

const userId = randomUUID();
const superAdmin = {
  id: userId,
  email: 'sa@example.test',
  role: Role.SUPER_ADMIN,
  tenantId: null,
  tenantName: null,
  mustConsent: false,
};

describe('mfaToken', () => {
  it('dura 5 minutos y devuelve la cuenta', () => {
    const challenge = tokens.createMfaChallenge(userId);
    expect(challenge).toMatchObject({ mfaRequired: true, expiresIn: 300 });
    const { iat, exp, aud } = jwt.decode(challenge.mfaToken);
    expect(exp - iat).toBe(300);
    expect(aud).toBe('nexoedu-web:mfa');
    expect(tokens.verifyMfaToken(challenge.mfaToken)).toBe(userId);
  });

  it('no sirve como access token ni al revés', () => {
    const { mfaToken } = tokens.createMfaChallenge(userId);
    expect(() => tokens.verifyAuthorization(`Bearer ${mfaToken}`)).toThrow();
    const access = tokens.signAccessToken(superAdmin, randomUUID());
    expect(() => tokens.verifyMfaToken(access)).toThrow();
  });

  it('rechaza uno vencido, sin propósito o mal formado', () => {
    const audience = 'nexoedu-web:mfa';
    for (const value of [
      jwt.sign({ sub: userId, purpose: 'mfa' }, { audience, expiresIn: -1 }),
      jwt.sign({ sub: userId }, { audience }),
      'no-es-un-jwt',
    ]) {
      expect(() => tokens.verifyMfaToken(value)).toThrow();
    }
  });
});
