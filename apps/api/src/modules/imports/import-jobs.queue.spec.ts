import { describe, expect, it, vi } from 'vitest';
import type { QueueService } from '../../infrastructure/queue/queue.service';
import { IMPORT_JOBS, ImportJobsQueue } from './import-jobs.queue';

const bull = vi.hoisted(() => ({ add: vi.fn(), getJob: vi.fn() }));

// Sin Redis: solo nos interesa con qué id se le habla a BullMQ.
vi.mock('bullmq', () => ({
  Queue: class {
    add = bull.add;
    getJob = bull.getJob;
    on = vi.fn();
  },
}));

describe('ImportJobsQueue', () => {
  it('usa un id distinto para validar y para confirmar el mismo lote', async () => {
    const queues = { connection: {}, isEnabled: () => true } as unknown as QueueService;
    const queue = new ImportJobsQueue(queues);
    queue.onModuleInit();
    const data = { tenantId: 't1', userId: 'u1', batchId: 'b1' };

    await queue.enqueue(IMPORT_JOBS.VALIDATE, data);
    await queue.enqueue(IMPORT_JOBS.CONFIRM, data);
    await queue.hasLiveJob(IMPORT_JOBS.VALIDATE, 'b1');
    await queue.hasLiveJob(IMPORT_JOBS.CONFIRM, 'b1');

    const added = bull.add.mock.calls.map(([, , options]) => (options as { jobId: string }).jobId);
    expect(added).toEqual(['import-validate-b1', 'import-confirm-b1']);
    expect(bull.getJob.mock.calls.map(([jobId]) => jobId)).toEqual(added);
  });
});
