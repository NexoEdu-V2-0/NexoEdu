import { describe, expect, it } from 'vitest';
import { createStudentSchema, personalDataSchema } from './schema';

const valid = {
  documentTypeCode: 'TI',
  documentNumber: '1.043 567ab',
  firstNames: ' Daniela ',
  lastNames: 'Ariza',
  birthDate: '2012-03-14',
  genderCode: '1',
  email: ' Daniela@Ejemplo.edu.co ',
  phone: '',
  address: '',
  localityId: 1,
  neighborhoodId: 2,
  gradeCode: '10',
  groupName: '',
  readyToGraduate: true,
};

describe('createStudentSchema', () => {
  it('normaliza como la API y manda null en los opcionales vacíos', () => {
    expect(createStudentSchema.parse(valid)).toMatchObject({
      documentNumber: '1043567AB',
      firstNames: 'Daniela',
      email: 'daniela@ejemplo.edu.co',
      phone: null,
      address: null,
      groupName: null,
    });
  });

  it('solo deja "por graduarse" en grado 11', () => {
    expect(createStudentSchema.parse(valid).readyToGraduate).toBe(false);
    expect(createStudentSchema.parse({ ...valid, gradeCode: '11' }).readyToGraduate).toBe(true);
  });

  it('rechaza edades fuera de 4 a 25 años', () => {
    const result = createStudentSchema.safeParse({ ...valid, birthDate: '1980-01-01' });
    expect(result.error?.issues[0]?.message).toBe('Debe tener entre 4 y 25 años.');
  });
});

describe('personalDataSchema', () => {
  it('deja corregir a un egresado mayor de 25 si no cambia su fecha de nacimiento', () => {
    const older = { ...valid, birthDate: '1996-03-14' };
    expect(personalDataSchema(older).safeParse(older).success).toBe(true);
    expect(personalDataSchema(older).safeParse({ ...older, birthDate: '1995-03-14' }).success).toBe(
      false,
    );
  });
});
