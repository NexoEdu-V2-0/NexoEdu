import { describe, expect, it } from 'vitest';
import {
  DOCUMENT_ACCEPT,
  documentChanged,
  documentFileError,
  documentFormSchema,
  EMPTY_DOCUMENT,
  SUBMISSION_ACCEPT,
  toDocumentForm,
} from './document.rules';

const saved = { name: 'Permiso', instructions: '', mustReturn: true, dueDate: null };
const pdf = new File(['%PDF-'], 'permiso.pdf', { type: 'application/pdf' });

describe('documentFormSchema', () => {
  const issues = (value: object) =>
    documentFormSchema
      .safeParse({ ...EMPTY_DOCUMENT, ...value })
      .error?.issues.map((issue) => issue.path[0]) ?? [];

  it('apagado no exige nada; encendido pide nombre y PDF', () => {
    expect(issues({})).toEqual([]);
    expect(issues({ enabled: true })).toEqual(['name', 'file']);
    expect(issues({ enabled: true, name: 'Permiso', file: pdf })).toEqual([]);
  });

  it('con un PDF ya guardado no hay que elegir otro', () => {
    expect(issues(toDocumentForm(saved))).toEqual([]);
  });
});

describe('documentChanged', () => {
  it('solo manda lo que cambió', () => {
    const form = toDocumentForm(saved);
    expect(documentChanged(saved, form)).toBe(false);
    expect(documentChanged(saved, { ...form, file: pdf })).toBe(true);
    expect(documentChanged(saved, { ...form, dueDate: '2027-01-30' })).toBe(true);
    expect(documentChanged(saved, { ...form, enabled: false })).toBe(true);
    expect(documentChanged(null, EMPTY_DOCUMENT)).toBe(false);
  });
});

it('documentFileError: la institución solo PDF, el estudiante también foto, máximo 5 MB', () => {
  const photo = new File(['x'], 'foto.jpg', { type: 'image/jpeg' });
  expect(documentFileError(photo, SUBMISSION_ACCEPT)).toBeNull();
  expect(documentFileError(photo, DOCUMENT_ACCEPT)).toMatch(/PDF/);
  const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'a.pdf', { type: 'application/pdf' });
  expect(documentFileError(big, SUBMISSION_ACCEPT)).toMatch(/5 MB/);
});
