import { ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { RequestContext } from '../../common/context/request-context';
import type { QueueService } from '../../infrastructure/queue/queue.service';
import type { TenantSchemaService } from '../../tenant-platform/tenant-schema.service';
import { ImportJobsProcessor, type ImportJobLike } from './import-jobs.processor';
import type { ImportsService } from './imports.service';

const DATA = { tenantId: 'tenant-1', userId: 'user-1', batchId: 'batch-1' };

/** Un trabajo falso de la cola `imports`. */
const job = (extra: Partial<ImportJobLike> = {}): ImportJobLike => ({
  name: 'imports:validate',
  data: DATA,
  attemptsMade: 1,
  opts: { attempts: 3 },
  ...extra,
});

function setup() {
  const imports = {
    runValidation: vi.fn().mockResolvedValue(undefined),
    runConfirmation: vi.fn().mockResolvedValue(undefined),
    failByWorker: vi.fn().mockResolvedValue(undefined),
  };
  const tenantSchemas = { findSchemaName: vi.fn().mockResolvedValue('tenant_000000000000') };
  const processor = new ImportJobsProcessor(
    {} as QueueService,
    imports as unknown as ImportsService,
    tenantSchemas as unknown as TenantSchemaService,
  );
  return { processor, imports, tenantSchemas };
}

describe('ImportJobsProcessor', () => {
  it('corre el trabajo en el contexto del colegio y del usuario', async () => {
    const { processor, imports } = setup();
    let seen: unknown;
    imports.runValidation.mockImplementation(async () => {
      seen = RequestContext.get();
    });

    await processor.process(job());

    expect(imports.runValidation).toHaveBeenCalledWith('batch-1');
    expect(seen).toMatchObject({
      user: { id: 'user-1', tenantId: 'tenant-1' },
      tenant: { id: 'tenant-1', schemaName: 'tenant_000000000000' },
    });
  });

  it('el trabajo de confirmar importa el lote', async () => {
    const { processor, imports } = setup();
    await processor.process(job({ name: 'imports:confirm' }));
    expect(imports.runConfirmation).toHaveBeenCalledWith('batch-1');
    expect(imports.runValidation).not.toHaveBeenCalled();
  });

  it('un choque de datos no se reintenta; cualquier otro error sí', async () => {
    const { processor, imports } = setup();
    imports.runConfirmation.mockRejectedValueOnce(new ConflictException());
    await expect(processor.process(job({ name: 'imports:confirm' }))).resolves.toBeUndefined();

    imports.runConfirmation.mockRejectedValueOnce(new Error('db caída'));
    await expect(processor.process(job({ name: 'imports:confirm' }))).rejects.toThrow('db caída');
  });

  it('no hace nada si el colegio no existe', async () => {
    const { processor, imports, tenantSchemas } = setup();
    tenantSchemas.findSchemaName.mockResolvedValue(null);
    await processor.process(job());
    expect(imports.runValidation).not.toHaveBeenCalled();
  });

  it('un intento intermedio fallido no marca el lote', async () => {
    const { processor, imports } = setup();
    await processor.handleFailed(job({ attemptsMade: 2 }));
    await processor.handleFailed(undefined);
    expect(imports.failByWorker).not.toHaveBeenCalled();
  });

  it.each([
    ['el último intento', { attemptsMade: 3 }],
    ['un trabajo atascado que ya no se reintenta', { attemptsMade: 1, finishedOn: 1 }],
  ])('%s deja el lote en FAILED', async (_, extra) => {
    const { processor, imports } = setup();
    await processor.handleFailed(job(extra));
    expect(imports.failByWorker).toHaveBeenCalledWith('batch-1');
  });

  it('si no se puede marcar el lote, no tumba el worker', async () => {
    const { processor, imports } = setup();
    imports.failByWorker.mockRejectedValue(new Error('db caída'));
    await expect(processor.handleFailed(job({ attemptsMade: 3 }))).resolves.toBeUndefined();
  });
});
