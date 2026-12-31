import { describe, expect, it } from 'vitest';
import { buildContactUpdate, hasMissingContact, isWebUrl, toContactForm } from './school.rules';
import type { MySchool } from './types';

const school: MySchool = {
  name: 'Colegio de Prueba',
  daneCode: '080001000001',
  status: 'ACTIVE',
  neighborhood: { id: 1, name: 'El Prado' },
  locality: { id: 1, name: 'Norte - Centro Histórico' },
  createdAt: '2026-12-10T12:00:00.000Z',
  principalName: null,
  address: 'Cra 1 # 2-3',
  phone: '605 000 0000',
  email: null,
  website: null,
};

describe('school.rules', () => {
  it('manda solo lo que cambió y borra con null lo que quedó vacío', () => {
    const values = { ...toContactForm(school), phone: '', email: 'contacto@prueba.test' };

    expect(buildContactUpdate(school, values)).toEqual({
      phone: null,
      email: 'contacto@prueba.test',
    });
  });

  it('sin cambios no hay nada que enviar', () => {
    expect(buildContactUpdate(school, toContactForm(school))).toBeNull();
  });

  it('detecta datos faltantes y enlaces que no son web', () => {
    expect(hasMissingContact(school)).toBe(true);
    expect(isWebUrl('https://prueba.test')).toBe(true);
    expect(isWebUrl('javascript:alert(1)')).toBe(false);
  });
});
