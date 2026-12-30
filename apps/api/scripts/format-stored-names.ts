/**
 * Arregla las mayúsculas de los nombres que se guardaron antes de la HU-80:
 * `pnpm --filter api names:format` solo cuenta lo que cambiaría y
 * `pnpm --filter api names:format --apply` lo guarda.
 *
 * Usa las mismas reglas que la API (format-name.ts). Se puede correr las veces
 * que sea: la segunda ya no encuentra nada. No toca `data_updated_at` ni el
 * historial, porque el dato es el mismo y el semáforo no debe ponerse en verde.
 * Un nombre con símbolos que la API ya no acepta se deja como está: las reglas
 * no saben arreglarlo y podrían dañarlo ("(SEDE B)" quedaría "(sede B)").
 */
import 'dotenv/config';
import {
  formatPersonName,
  formatSchoolName,
  PERSON_NAME_PATTERN,
  SCHOOL_NAME_PATTERN,
} from '../src/common/utils/format-name';
import { CorePrismaService } from '../src/core/prisma/core-prisma.service';
import { TenantPrismaFactory } from '../src/tenant-platform/tenant-prisma.factory';

const apply = process.argv.includes('--apply');

function fixPersonName(name: string): string {
  return PERSON_NAME_PATTERN.test(name) ? formatPersonName(name) : name;
}

async function main(): Promise<void> {
  const core = new CorePrismaService();
  const tenants = new TenantPrismaFactory();
  try {
    // Un colegio en PROVISIONING o ERROR puede no tener su tabla de estudiantes.
    const schools = await core.tenant.findMany({
      select: { id: true, name: true, schemaName: true, status: true },
      orderBy: { name: 'asc' },
    });
    for (const school of schools) {
      const name = SCHOOL_NAME_PATTERN.test(school.name)
        ? formatSchoolName(school.name)
        : school.name;
      if (name !== school.name) {
        console.log(`Colegio: "${school.name}" → "${name}"`);
        if (apply) await core.tenant.update({ where: { id: school.id }, data: { name } });
      }
      if (school.status !== 'ACTIVE' && school.status !== 'INACTIVE') continue;

      const db = tenants.forSchema(school.schemaName);
      const students = await db.student.findMany({
        select: { id: true, firstNames: true, lastNames: true },
      });
      let changed = 0;
      for (const student of students) {
        const firstNames = fixPersonName(student.firstNames);
        const lastNames = fixPersonName(student.lastNames);
        if (firstNames === student.firstNames && lastNames === student.lastNames) continue;
        changed += 1;
        if (apply) {
          await db.student.update({ where: { id: student.id }, data: { firstNames, lastNames } });
        }
      }
      // Solo conteos: los nombres de estudiantes no van a la consola (Ley 1581).
      console.log(`${name}: ${changed} de ${students.length} estudiantes por corregir`);
    }
    console.log(
      apply ? 'Listo, cambios guardados.' : 'No se guardó nada. Usa --apply para guardar.',
    );
  } finally {
    await tenants.onModuleDestroy();
    await core.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Solo el tipo: el mensaje puede traer la URL de conexión o datos de una fila.
  console.error(error);
  process.exitCode = 1;
});
