import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../core/audit/audit.service';
import type { CatalogService } from '../../core/catalogs/catalog.service';
import type { StudentHistoryService } from '../students/student-history.service';
import type { CampaignNotifier } from './campaign-notifier';
import type { EligibleCampaignRow } from './eligibility.repository';
import type { EligibilityService } from './eligibility.service';
import type { CampaignStudentRow, MyCampaignsRepository } from './my-campaigns.repository';
import { MyCampaignsService } from './my-campaigns.service';

const student: CampaignStudentRow = {
  id: 's1',
  email: 'ana@example.test',
  phone: null,
  address: null,
  localityId: 1,
  neighborhoodId: 10,
  occupationStatus: null,
  occupationPlace: null,
  occupationSince: null,
};

const campaign: EligibleCampaignRow = {
  origin: 'INSTITUTIONAL',
  id: 'c1',
  title: 'Contacto',
  description: 'x',
  startsAt: new Date('2026-12-01T00:00:00Z'),
  endsAt: new Date('2027-01-01T00:00:00Z'),
  isSystemCampaign: false,
  fieldsToUpdate: ['phone', 'localityId', 'neighborhoodId'],
  imageKey: null,
  enrollmentStatus: null,
};

function setup(rows: EligibleCampaignRow[] = [campaign]) {
  const repository = {
    findStudentByUserId: vi.fn().mockResolvedValue(student),
    enroll: vi.fn().mockResolvedValue(undefined),
    // Corre el callback del historial como lo haría la transacción real.
    saveCampaignData: vi.fn(
      async (_id: string, _ref: unknown, _data: unknown, record: (tx: unknown) => unknown) => ({
        changes: await record({}),
        completed: true,
      }),
    ),
  };
  const eligibility = { listEligibleCampaigns: vi.fn().mockResolvedValue(rows) };
  const history = { recordChanges: vi.fn().mockResolvedValue([]) };
  const catalogs = { assertValid: vi.fn().mockResolvedValue(undefined) };
  const audit = { log: vi.fn().mockResolvedValue(undefined) };
  const notifier = { onEnrollmentCompleted: vi.fn().mockResolvedValue(undefined) };
  const service = new MyCampaignsService(
    repository as unknown as MyCampaignsRepository,
    eligibility as unknown as EligibilityService,
    history as unknown as StudentHistoryService,
    catalogs as unknown as CatalogService,
    audit as unknown as AuditService,
    notifier as unknown as CampaignNotifier,
  );
  return { service, repository, history, catalogs, audit };
}

describe('MyCampaignsService', () => {
  it('404 si la cuenta no tiene perfil en el colegio', async () => {
    const { service, repository } = setup();
    repository.findStudentByUserId.mockResolvedValue(null);
    await expect(service.list('u1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('404 si la campaña no está entre las que el estudiante puede ver', async () => {
    const { service } = setup([]);
    await expect(service.enroll('u1', 'INSTITUTIONAL', 'c1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('no vuelve a inscribir a quien ya estaba inscrito', async () => {
    const { service, repository } = setup([{ ...campaign, enrollmentStatus: 'UPDATED' }]);
    const card = await service.enroll('u1', 'INSTITUTIONAL', 'c1');
    expect(card.enrollmentStatus).toBe('UPDATED');
    expect(repository.enroll).not.toHaveBeenCalled();
  });

  it('valida el barrio contra la localidad actual aunque solo cambie el barrio', async () => {
    const { service, catalogs } = setup();
    await service.updateData('u1', 'INSTITUTIONAL', 'c1', { neighborhoodId: 11 });
    expect(catalogs.assertValid).toHaveBeenCalledWith({ localityId: 1, neighborhoodId: 11 });
  });

  it('un campo que la campaña no pide es 400 y no guarda nada', async () => {
    const { service, repository } = setup();
    await expect(
      service.updateData('u1', 'INSTITUTIONAL', 'c1', { email: 'otro@example.test' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.saveCampaignData).not.toHaveBeenCalled();
  });

  it('guarda el historial como STUDENT_CAMPAIGN y audita solo si hubo cambios', async () => {
    const { service, history, audit } = setup();
    history.recordChanges.mockResolvedValueOnce([]);
    await service.updateData('u1', 'INSTITUTIONAL', 'c1', {});
    expect(audit.log).not.toHaveBeenCalled();

    history.recordChanges.mockResolvedValueOnce([
      { field: 'phone', oldValue: null, newValue: '3' },
    ]);
    const card = await service.updateData('u1', 'INSTITUTIONAL', 'c1', { phone: '3' });
    expect(history.recordChanges).toHaveBeenLastCalledWith(
      {},
      expect.objectContaining({
        studentId: 's1',
        fields: ['phone'],
        source: 'STUDENT_CAMPAIGN',
        changedByUserId: 'u1',
      }),
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'STUDENT_UPDATED',
        metadata: { fields: ['phone'], source: 'STUDENT_CAMPAIGN' },
      }),
    );
    expect(card.enrollmentStatus).toBe('UPDATED');
  });
});
