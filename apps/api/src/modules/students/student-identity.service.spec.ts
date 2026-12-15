import { describe, expect, it, vi } from 'vitest';
import type { StudentIdentityRepository } from './student-identity.repository';
import { StudentIdentityService } from './student-identity.service';

const document = { documentNumber: 'PRUEBA123', tenantId: 'school-1' };
const otherDocument = { documentNumber: 'PRUEBA456', tenantId: 'school-2' };
const email = 'estudiante@example.test';

function setup() {
  const repository = {
    findDocuments: vi.fn<StudentIdentityRepository['findDocuments']>(),
    findEmails: vi.fn<StudentIdentityRepository['findEmails']>(),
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

  it('devuelve el colegio de cada documento encontrado en una sola consulta', async () => {
    const { service, repository } = setup();
    const numbers = [document.documentNumber, otherDocument.documentNumber, 'SINREGISTRO'];
    repository.findDocuments.mockResolvedValue([document, otherDocument]);

    await expect(service.findTakenDocuments(numbers)).resolves.toEqual([document, otherDocument]);
    expect(repository.findDocuments).toHaveBeenCalledExactlyOnceWith(numbers);
  });

  it.each([
    { users: [{ email }], taken: true },
    { users: [], taken: false },
  ])('indica si el correo está registrado ($taken)', async ({ users, taken }) => {
    const { service, repository } = setup();
    repository.findEmails.mockResolvedValue(users);

    await expect(service.isEmailTaken(email)).resolves.toBe(taken);
    expect(repository.findEmails).toHaveBeenCalledExactlyOnceWith([email]);
  });

  it('devuelve solo los correos encontrados en una sola consulta', async () => {
    const { service, repository } = setup();
    const adminEmail = 'admin@example.test';
    const emails = [email, adminEmail, 'sin-registro@example.test'];
    repository.findEmails.mockResolvedValue([{ email }, { email: adminEmail }]);

    await expect(service.findTakenEmails(emails)).resolves.toEqual([email, adminEmail]);
    expect(repository.findEmails).toHaveBeenCalledExactlyOnceWith(emails);
  });
});
