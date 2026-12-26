import { describe, expect, it, vi } from 'vitest';
import type { StudentIdentityRepository } from './student-identity.repository';
import { StudentIdentityService } from './student-identity.service';

const document = { documentNumber: 'PRUEBA123', tenantId: 'school-1', userId: 'user-1' };
const otherDocument = { documentNumber: 'PRUEBA456', tenantId: 'school-2', userId: 'user-2' };
const email = 'estudiante@example.test';

function setup() {
  const repository = {
    findDocuments: vi.fn<StudentIdentityRepository['findDocuments']>(),
    findEmails: vi.fn<StudentIdentityRepository['findEmails']>(),
    findPendingActivation: vi.fn<StudentIdentityRepository['findPendingActivation']>(),
    findPendingActivationByTenant:
      vi.fn<StudentIdentityRepository['findPendingActivationByTenant']>(),
  };
  const service = new StudentIdentityService(repository as unknown as StudentIdentityRepository);
  return { service, repository };
}

describe('StudentIdentityService', () => {
  it.each([
    { documents: [document], taken: true },
    { documents: [], taken: false },
  ])('indica si el documento está registrado ($taken)', async ({ documents, taken }) => {
    const { service, repository } = setup();
    repository.findDocuments.mockResolvedValue(documents);

    await expect(service.isDocumentTaken(document.documentNumber)).resolves.toBe(taken);
    expect(repository.findDocuments).toHaveBeenCalledExactlyOnceWith([document.documentNumber]);
  });

  it('devuelve el colegio y la cuenta de cada documento encontrado en una sola consulta', async () => {
    const { service, repository } = setup();
    const numbers = [document.documentNumber, otherDocument.documentNumber, 'SINREGISTRO'];
    repository.findDocuments.mockResolvedValue([document, otherDocument]);

    await expect(service.findTakenDocuments(numbers)).resolves.toEqual([document, otherDocument]);
    expect(repository.findDocuments).toHaveBeenCalledExactlyOnceWith(numbers);
  });

  it.each([
    { users: [{ id: 'user-1', email }], taken: true },
    { users: [], taken: false },
  ])('indica si el correo está registrado ($taken)', async ({ users, taken }) => {
    const { service, repository } = setup();
    repository.findEmails.mockResolvedValue(users);

    await expect(service.isEmailTaken(email)).resolves.toBe(taken);
    expect(repository.findEmails).toHaveBeenCalledExactlyOnceWith([email]);
  });

  it('devuelve el id de la cuenta de cada correo encontrado como userId', async () => {
    const { service, repository } = setup();
    repository.findEmails.mockResolvedValue([{ id: 'user-1', email }]);

    await expect(service.findTakenEmails([email])).resolves.toEqual([{ email, userId: 'user-1' }]);
  });

  it('devuelve solo los correos encontrados en una sola consulta', async () => {
    const { service, repository } = setup();
    const adminEmail = 'admin@example.test';
    const emails = [email, adminEmail, 'sin-registro@example.test'];
    repository.findEmails.mockResolvedValue([
      { id: 'user-1', email },
      { id: 'user-3', email: adminEmail },
    ]);

    await expect(service.findTakenEmails(emails)).resolves.toEqual([
      { email, userId: 'user-1' },
      { email: adminEmail, userId: 'user-3' },
    ]);
    expect(repository.findEmails).toHaveBeenCalledExactlyOnceWith(emails);
  });

  it('devuelve las cuentas pendientes de activación en una sola consulta', async () => {
    const { service, repository } = setup();
    repository.findPendingActivation.mockResolvedValue([{ id: 'user-1' }]);

    const pending = await service.findPendingActivation(['user-1', 'user-2']);
    expect([...pending]).toEqual(['user-1']);
    expect(repository.findPendingActivation).toHaveBeenCalledExactlyOnceWith(['user-1', 'user-2']);
  });

  it('no consulta public si la página viene vacía', async () => {
    const { service, repository } = setup();
    await expect(service.findPendingActivation([])).resolves.toEqual(new Set());
    expect(repository.findPendingActivation).not.toHaveBeenCalled();
  });

  it('devuelve los ids de las cuentas sin activar de un colegio', async () => {
    const { service, repository } = setup();
    repository.findPendingActivationByTenant.mockResolvedValue([{ id: 'user-1' }]);

    await expect(service.findPendingActivationUserIdsInSchool('school-1')).resolves.toEqual([
      'user-1',
    ]);
    expect(repository.findPendingActivationByTenant).toHaveBeenCalledExactlyOnceWith('school-1');
  });
});
