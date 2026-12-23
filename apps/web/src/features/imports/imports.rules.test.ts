import { ImportStatus, type ImportBatchSummary } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import {
  canRetryImport,
  countRowsWithErrors,
  formatBogotaDateTime,
  formatBogotaTime,
  formatFileSize,
  importRefetchInterval,
  importTimeline,
  importedBreakdown,
  invitationsStatusText,
  parseImportListParams,
  pluralize,
  toImportListQuery,
  validateImportFile,
} from './imports.rules';

const MB = 1024 * 1024;

describe('formatFileSize', () => {
  it('usa KB sin decimales por debajo de 1 MB', () => {
    expect(formatFileSize(212 * 1024)).toBe('212 KB');
    expect(formatFileSize(10)).toBe('1 KB');
  });

  it('usa MB con un decimal y coma', () => {
    expect(formatFileSize(7.4 * MB)).toBe('7,4 MB');
    expect(formatFileSize(5 * MB)).toBe('5 MB');
  });
});

describe('validateImportFile', () => {
  it('acepta .xlsx y .csv hasta 5 MB', () => {
    expect(validateImportFile({ name: 'grado11.xlsx', size: 212 * 1024 })).toEqual({
      ok: true,
      detail: '212 KB · formato .xlsx válido',
    });
    expect(validateImportFile({ name: 'GRADO9.CSV', size: 5 * MB }).ok).toBe(true);
  });

  it('rechaza un archivo de más de 5 MB con el texto del diseño', () => {
    expect(validateImportFile({ name: 'todos.xlsx', size: 7.4 * MB })).toEqual({
      ok: false,
      detail: '7,4 MB · demasiado grande',
      message:
        'El archivo pesa 7,4 MB y el máximo es 5 MB. Revisa que sea el correcto o divídelo en dos cargas.',
    });
  });

  it('rechaza otras extensiones o archivos sin extensión', () => {
    expect(validateImportFile({ name: 'lista.pdf', size: 1024 }).ok).toBe(false);
    expect(validateImportFile({ name: 'lista', size: 1024 }).ok).toBe(false);
  });
});

describe('countRowsWithErrors', () => {
  it('cuenta cada fila una sola vez', () => {
    const errors = [4, 9, 9, 15].map((rowNumber) => ({
      rowNumber,
      column: null,
      code: 'REQUIRED' as const,
      message: 'x',
    }));
    expect(countRowsWithErrors(errors)).toBe(3);
    expect(countRowsWithErrors([])).toBe(0);
  });
});

describe('pluralize', () => {
  it('elige la forma según la cantidad', () => {
    expect(pluralize(1, 'error', 'errores')).toBe('1 error');
    expect(pluralize(0, 'error', 'errores')).toBe('0 errores');
    expect(pluralize(5000, 'fila', 'filas')).toBe('5.000 filas');
  });
});

describe('fechas en Bogotá', () => {
  it('pasa de UTC a la hora de Bogotá (UTC-5)', () => {
    expect(formatBogotaDateTime('2026-12-14T15:21:00Z')).toBe('14/12/2026 · 10:21');
    expect(formatBogotaTime('2026-12-12T02:05:00Z')).toBe('21:05');
  });
});

describe('importRefetchInterval', () => {
  const interval = (status: ImportStatus, invitationsPending: number | null = null) =>
    importRefetchInterval({ status, invitationsPending });

  it('refresca mientras el lote se revisa o se guarda', () => {
    expect(interval(ImportStatus.VALIDATING)).toBe(2000);
    expect(interval(ImportStatus.IMPORTING)).toBe(2000);
    expect(interval(ImportStatus.VALID)).toBe(false);
    expect(importRefetchInterval(undefined)).toBe(false);
  });

  it('ya importado, refresca más lento hasta que no queden invitaciones en espera', () => {
    expect(interval(ImportStatus.IMPORTED, 3)).toBe(10_000);
    expect(interval(ImportStatus.IMPORTED, 0)).toBe(false);
  });
});

describe('parseImportListParams y toImportListQuery', () => {
  it('sin filtros manda solo page y pageSize', () => {
    const params = parseImportListParams(new URLSearchParams());
    expect(params).toEqual({ page: 1, pageSize: 20 });
    expect(toImportListQuery(params)).toBe('page=1&pageSize=20');
  });

  it('lee filtros válidos de la URL', () => {
    const params = parseImportListParams(
      new URLSearchParams('page=3&search= grado &status=INVALID&sort=-errorCount'),
    );
    expect(params).toEqual({
      page: 3,
      pageSize: 20,
      search: 'grado',
      status: 'INVALID',
      sort: '-errorCount',
    });
  });

  it('ignora valores que no existen', () => {
    const params = parseImportListParams(
      new URLSearchParams('page=-2&status=BORRADO&sort=-password'),
    );
    expect(params).toEqual({ page: 1, pageSize: 20 });
  });
});

describe('importTimeline', () => {
  const batch = {
    id: 'b1',
    fileName: 'grado10.xlsx',
    status: ImportStatus.IMPORTED,
    totalRows: 98,
    errorCount: 0,
    newCount: 80,
    updateCount: 18,
    importedCount: 98,
    invitationsPending: null,
    uploadedByUserId: 'u1',
    createdAt: '2026-12-11T21:02:00Z',
    finishedAt: '2026-12-11T21:03:00Z',
  };

  it('sin fechas de revisión ni de invitaciones muestra subida y guardado', () => {
    expect(importTimeline(batch)).toEqual([
      { title: 'Archivo subido', detail: '11/12/2026 · 16:02' },
      { title: 'Importación guardada', detail: '16:03 · 80 nuevos y 18 actualizados' },
    ]);
  });

  it('con todas las fechas muestra los cuatro eventos', () => {
    const events = importTimeline({
      ...batch,
      uploadedByEmail: 'demo@ejemplo.edu.co',
      validatedAt: '2026-12-11T21:02:30Z',
      invitationsSent: 80,
      invitationsSentAt: '2026-12-11T21:05:00Z',
    });
    expect(events.map((event) => event.detail)).toEqual([
      '11/12/2026 · 16:02 · por demo@ejemplo.edu.co',
      '16:02 · 98 filas, sin errores',
      '16:03 · 80 nuevos y 18 actualizados',
      '16:05 · 80 correos',
    ]);
  });
});

describe('conteos de una carga importada', () => {
  const batch: ImportBatchSummary = {
    id: 'b1',
    fileName: 'grado10.xlsx',
    status: ImportStatus.IMPORTED,
    totalRows: 98,
    errorCount: 0,
    newCount: 80,
    updateCount: 18,
    unchangedCount: 3,
    importedCount: 98,
    invitationsPending: 0,
    uploadedByUserId: 'u1',
    createdAt: '2026-12-11T21:02:00Z',
    finishedAt: '2026-12-11T21:03:00Z',
  };

  it('no cuenta como actualizadas las filas sin cambios', () => {
    expect(importedBreakdown(batch)).toBe('80 nuevos, 15 actualizados y 3 sin cambios');
    expect(importedBreakdown({ ...batch, unchangedCount: 0 })).toBe('80 nuevos y 18 actualizados');
  });

  it('resume las invitaciones con los conteos del lote', () => {
    expect(
      invitationsStatusText({
        ...batch,
        invitationsTotal: 79,
        invitationsSent: 50,
        invitationsPending: 27,
        invitationsFailed: 2,
      }),
    ).toBe('Invitaciones por correo: 50 de 79 enviadas, 27 en espera, 2 sin poder enviarse.');
    expect(invitationsStatusText({ ...batch, invitationsTotal: null })).toBeNull();
    expect(invitationsStatusText({ ...batch, invitationsTotal: 0 })).toBeNull();
  });

  it('solo un choque de datos impide reintentar', () => {
    expect(canRetryImport({ ...batch, failureReason: 'CONFLICT' })).toBe(false);
    expect(canRetryImport({ ...batch, failureReason: 'WORKER_ERROR' })).toBe(true);
  });
});
