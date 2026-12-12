/**
 * Forma mínima de un estudiante en la API (HU-20).
 *
 * Solo trae lo necesario para probar el aislamiento entre colegios: son datos
 * de menores, así que no exponemos nada más hasta que S2 defina la lista real.
 * TODO(HU-28, S2): reemplazar por `StudentListItem` y `StudentDetail` de
 * `@nexoedu/shared` cuando lleguen al contrato.
 */
export interface StudentSummary {
  id: string;
  firstNames: string;
  lastNames: string;
  gradeCode: string;
  status: 'ACTIVE' | 'ALUMNI' | 'INACTIVE';
}
