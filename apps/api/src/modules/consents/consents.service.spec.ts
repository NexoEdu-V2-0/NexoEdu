import { Role, type ConsentRequest } from '@nexoedu/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runWithRequestContext } from '../../common/context/request-context';
import type { AuditService } from '../../core/audit/audit.service';
import type { CatalogService } from '../../core/catalogs/catalog.service';
import type { ConsentsRepository } from './consents.repository';
import { ConsentsService } from './consents.service';

const policy = {
  version: 'base-2026-12',
  content: 'Política de prueba.',
  publishedAt: new Date('2026-12-01T00:00:00Z'),
};
const student = {
  id: 'student-1',
  birthDate: new Date('2008-12-15T00:00:00Z'),
  consentRecords: [],
};
const guardian = {
  fullName: ' Acudiente de prueba ',
  documentTypeCode: 'CC',
  documentNumber: '123FAKE',
  relationship: ' Madre ',
};
const ip = '127.0.0.1';

function setup() {
  const repository = {
    currentPolicy: vi.fn().mockResolvedValue(policy),
    studentConsent: vi.fn().mockResolvedValue(student),
    insert: vi.fn().mockResolvedValue('record-1'),
    publish: vi.fn().mockResolvedValue({ ...policy, version: 'new-version' }),
  };
  const catalog = { assertValid: vi.fn().mockResolvedValue(undefined) };
  const audit = { log: vi.fn().mockResolvedValue(undefined) };
  const service = new ConsentsService(
    repository as unknown as ConsentsRepository,
    catalog as unknown as CatalogService,
    audit as unknown as AuditService,
  );
  return { service, repository, catalog, audit };
}

function asStudent<T>(callback: () => T): T {
  return runWithRequestContext(
    {
      correlationId: 'request-1',
      ip,
      user: { id: 'user-1', role: Role.STUDENT, tenantId: 'school-1', sessionId: 'session-1' },
    },
    callback,
  );
}

describe('ConsentsService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-15T02:00:00Z'));
  });

  afterEach(() => vi.useRealTimers());

  it('distingue una aceptación vigente de una cuenta sin perfil o sin aceptación', async () => {
    const { service, repository } = setup();
    repository.studentConsent
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(student)
      .mockResolvedValueOnce({ ...student, consentRecords: [{ givenBy: 'GUARDIAN' }] });
    await expect(service.mustConsent('user-1')).resolves.toBe(true);
    await expect(service.mustConsent('user-1')).resolves.toBe(true);
    await expect(service.mustConsent('user-1')).resolves.toBe(false);
    expect(repository.studentConsent).toHaveBeenLastCalledWith('user-1');
  });

  it('si resulta ser menor, la autorización que dio él mismo ya no basta', async () => {
    const { service, repository } = setup();
    const consentRecords = [{ givenBy: 'STUDENT' }];
    const adult = { ...student, birthDate: new Date('2008-12-14T00:00:00Z'), consentRecords };
    repository.studentConsent.mockResolvedValueOnce(adult);
    await expect(service.mustConsent('user-1')).resolves.toBe(false);

    repository.studentConsent.mockResolvedValueOnce({ ...student, consentRecords });
    await expect(service.mustConsent('user-1')).resolves.toBe(true);
  });

  it('devuelve 404 cuando falta la política o el perfil', async () => {
    const { service, repository } = setup();
    repository.currentPolicy.mockResolvedValueOnce(null);
    repository.studentConsent.mockResolvedValueOnce(null);
    await expect(service.currentPolicy()).rejects.toMatchObject({ status: 404 });
    await expect(asStudent(() => service.status())).rejects.toMatchObject({ status: 404 });
  });

  it('registra la aceptación del acudiente con la versión vigente y vuelve a consultar el estado', async () => {
    const { service, repository, catalog, audit } = setup();
    repository.studentConsent
      .mockResolvedValueOnce(student)
      .mockResolvedValueOnce({ ...student, consentRecords: [{ givenBy: 'GUARDIAN' }] });

    await expect(
      asStudent(() => service.accept({ givenBy: 'GUARDIAN', guardian }, 'Prueba HU-31')),
    ).resolves.toEqual({ mustConsent: false, requiresGuardianConsent: true });
    expect(catalog.assertValid).toHaveBeenCalledWith({
      documentTypeCode: guardian.documentTypeCode,
    });
    expect(repository.insert).toHaveBeenCalledWith({
      studentId: student.id,
      userId: 'user-1',
      policyVersion: policy.version,
      givenBy: 'GUARDIAN',
      guardianFullName: guardian.fullName.trim(),
      guardianDocumentType: guardian.documentTypeCode,
      guardianDocumentNumber: guardian.documentNumber,
      guardianRelationship: guardian.relationship.trim(),
      ip,
      userAgent: 'Prueba HU-31',
    });
    expect(audit.log).toHaveBeenCalledWith({
      action: 'CONSENT_GIVEN',
      entityType: 'consent_record',
      entityId: 'record-1',
    });
  });

  it('permite que el estudiante autorice al cumplir 18 años en Bogotá', async () => {
    const { service, repository, catalog } = setup();
    vi.setSystemTime(new Date('2026-12-15T05:00:00Z'));
    repository.studentConsent
      .mockResolvedValueOnce(student)
      .mockResolvedValueOnce({ ...student, consentRecords: [{ givenBy: 'GUARDIAN' }] });

    await expect(asStudent(() => service.accept({ givenBy: 'STUDENT' }))).resolves.toEqual({
      mustConsent: false,
      requiresGuardianConsent: false,
    });
    expect(repository.insert).toHaveBeenCalledWith(expect.objectContaining({ givenBy: 'STUDENT' }));
    expect(catalog.assertValid).not.toHaveBeenCalled();
  });

  it.each<{ input: ConsentRequest; adult: boolean }>([
    { input: { givenBy: 'STUDENT' }, adult: false },
    { input: { givenBy: 'GUARDIAN' }, adult: false },
    { input: { givenBy: 'GUARDIAN', guardian }, adult: true },
  ])(
    'rechaza una aceptación incompatible con la edad: $input.givenBy',
    async ({ input, adult }) => {
      const { service, repository, audit } = setup();
      if (adult) vi.setSystemTime(new Date('2026-12-15T05:00:00Z'));

      await expect(asStudent(() => service.accept(input))).rejects.toMatchObject({ status: 400 });
      expect(repository.insert).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    },
  );

  it('publica una nueva versión con el administrador y registra una auditoría sin el texto', async () => {
    const { service, repository, audit } = setup();
    const result = await runWithRequestContext(
      {
        correlationId: 'request-2',
        ip,
        user: {
          id: 'admin-1',
          role: Role.INSTITUTION_ADMIN,
          tenantId: 'school-1',
          sessionId: 'session-1',
        },
      },
      () => service.publish(policy.content),
    );

    expect(repository.publish).toHaveBeenCalledWith(expect.any(String), policy.content, 'admin-1');
    expect(result).toEqual({
      ...policy,
      version: 'new-version',
      publishedAt: policy.publishedAt.toISOString(),
      isBaseText: false,
    });
    expect(audit.log).toHaveBeenCalledWith({
      action: 'CONSENT_POLICY_UPDATED',
      entityType: 'consent_policy',
      entityId: 'new-version',
    });
  });
});
