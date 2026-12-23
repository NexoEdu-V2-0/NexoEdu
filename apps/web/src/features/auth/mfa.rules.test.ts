import { describe, expect, it } from 'vitest';
import { mfaCodeSchema, setupDataFrom } from './mfa.rules';

describe('mfaCodeSchema', () => {
  it('exige los seis dígitos', () => {
    expect(mfaCodeSchema.safeParse({ code: '012345' }).success).toBe(true);
    expect(mfaCodeSchema.safeParse({ code: '12345' }).success).toBe(false);
    expect(mfaCodeSchema.safeParse({ code: '' }).success).toBe(false);
  });
});

describe('setupDataFrom', () => {
  const url = (secret: string) => `otpauth://totp/NexoEdu:a%40b.co?secret=${secret}&issuer=NexoEdu`;

  it('saca la cuenta y la clave en grupos de cuatro, sin espacio al final', () => {
    expect(setupDataFrom(url('JBSWY3DPEHPK3PXP'))).toEqual({
      account: 'a@b.co',
      key: 'JBSW Y3DP EHPK 3PXP',
    });
    expect(setupDataFrom(url('JBSWY3')).key).toBe('JBSW Y3');
  });

  it('sirve si la cuenta no trae emisor o falta la clave', () => {
    expect(setupDataFrom('otpauth://totp/a%40b.co')).toEqual({ account: 'a@b.co', key: '' });
  });
});
