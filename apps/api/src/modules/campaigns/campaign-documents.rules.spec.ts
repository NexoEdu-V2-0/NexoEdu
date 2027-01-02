import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  canSubmitDocument,
  isPurgeable,
  nextDocument,
  toCampaignDocument,
  toMyCampaignDocument,
  toSubmissionItem,
  type StoredDocument,
} from './campaign-documents.rules';

const document: StoredDocument = {
  name: 'Autorización',
  instructions: 'Fírmala.',
  mustReturn: true,
  dueDate: '2027-01-10',
  fileKey: 'documents/t/a.pdf',
};
const campaign = { document, status: 'ACTIVE' as const, endsAt: new Date('2027-01-20T00:00:00Z') };
// 10 de enero, 11:59 p. m. en Bogotá: todavía es el último día.
const lastMinute = new Date('2027-01-11T04:59:00Z');
const nextDay = new Date('2027-01-11T05:00:00Z');

describe('nextDocument', () => {
  const input = { name: 'Nuevo', instructions: '', mustReturn: true, dueDate: null };

  it('conserva el archivo si no llega uno nuevo', () => {
    expect(nextDocument(input, document, null, false).fileKey).toBe(document.fileKey);
    expect(nextDocument(input, document, 'documents/t/b.pdf', false).fileKey).toMatch(/b\.pdf$/);
  });

  it('quita la fecha límite si no hay que devolverlo', () => {
    const next = nextDocument(
      { ...input, mustReturn: false, dueDate: '2027-01-10' },
      document,
      null,
      false,
    );
    expect(next.dueDate).toBeNull();
  });

  it('con envíos solo deja cambiar los textos y la fecha', () => {
    expect(nextDocument(input, document, null, true).name).toBe('Nuevo');
    expect(() => nextDocument(input, document, 'documents/t/b.pdf', true)).toThrow(
      ConflictException,
    );
    expect(() => nextDocument({ ...input, mustReturn: false }, document, null, true)).toThrow(
      ConflictException,
    );
  });
});

describe('canSubmitDocument', () => {
  it('deja subirlo hasta el final del último día en Bogotá', () => {
    expect(canSubmitDocument(campaign, null, lastMinute)).toBe(true);
    expect(canSubmitDocument(campaign, null, nextDay)).toBe(false);
  });

  it('si se lo devolvieron, lo sube aunque haya pasado la fecha', () => {
    expect(canSubmitDocument(campaign, { status: 'RETURNED' }, nextDay)).toBe(true);
  });

  it('no se cambia mientras está en revisión ni aprobado', () => {
    expect(canSubmitDocument(campaign, { status: 'IN_REVIEW' }, lastMinute)).toBe(false);
    expect(canSubmitDocument(campaign, { status: 'APPROVED' }, lastMinute)).toBe(false);
  });

  it('sin fecha límite manda el cierre de la campaña', () => {
    const open = { ...campaign, document: { ...document, dueDate: null } };
    expect(canSubmitDocument(open, null, nextDay)).toBe(true);
    expect(canSubmitDocument({ ...open, status: 'CLOSED' }, null, nextDay)).toBe(false);
    expect(canSubmitDocument(open, null, new Date('2027-01-21T00:00:00Z'))).toBe(false);
  });

  it('un documento que solo se descarga no se sube', () => {
    const readOnly = { ...campaign, document: { ...document, mustReturn: false } };
    expect(canSubmitDocument(readOnly, null, lastMinute)).toBe(false);
  });
});

describe('respuestas', () => {
  const submission = {
    campaignId: 'c1',
    fileKey: 'documents/t/x.webp',
    status: 'RETURNED' as const,
    returnReason: 'Falta la firma.',
    submittedAt: new Date('2027-01-05T00:00:00Z'),
    reviewedAt: null,
  };

  it('nunca incluyen la clave del archivo', () => {
    const mine = toMyCampaignDocument(campaign, submission, nextDay);
    expect(mine).toMatchObject({ status: 'RETURNED', canSubmit: true, hasFile: true });
    expect(toCampaignDocument(document)).not.toHaveProperty('fileKey');
    expect(mine).not.toHaveProperty('fileKey');
    expect(toMyCampaignDocument({ ...campaign, document: null }, null, nextDay)).toBeNull();
  });

  it('la revisión dice si es foto o PDF y deja en nulo al que no ha enviado', () => {
    const student = { id: 's', firstNames: 'A', lastNames: 'B', gradeCode: '9', groupName: null };
    expect(toSubmissionItem({ ...student, campaignDocuments: [submission] }).fileKind).toBe(
      'IMAGE',
    );
    expect(toSubmissionItem({ ...student, campaignDocuments: [] })).toMatchObject({
      status: null,
      fileKind: null,
    });
  });
});

describe('isPurgeable', () => {
  it('cuenta 90 días desde lo que termine de último', () => {
    const endsAt = new Date('2027-01-01T00:00:00Z');
    const noDue = { endsAt, document: { ...document, dueDate: null } };
    expect(isPurgeable(noDue, new Date('2027-03-31T23:59:00Z'))).toBe(false);
    expect(isPurgeable(noDue, new Date('2027-04-01T00:00:00Z'))).toBe(true);
    expect(isPurgeable({ endsAt, document }, new Date('2027-04-01T00:00:00Z'))).toBe(false);
    expect(isPurgeable({ endsAt: null, document }, new Date('2030-01-01T00:00:00Z'))).toBe(false);
  });
});
