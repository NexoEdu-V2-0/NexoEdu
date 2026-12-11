/**
 * Funciones puras del runner de migraciones de colegios (HU-08). No tocan la
 * base ni el disco, así que se prueban solas en tenant-migration.rules.spec.ts.
 */

/** Único formato válido para el schema de un colegio: `tenant_` + 12 hex. */
export const TENANT_SCHEMA_PATTERN = /^tenant_[0-9a-f]{12}$/;

/** Resultado de migrar un colegio. */
export type MigrationResult = 'APPLIED' | 'SKIPPED' | 'FAILED';

/** Lo que pasó con un colegio: lo devuelve TenantMigrator y lo imprime el runner. */
export interface MigrationReport {
  schemaName: string;
  /** APPLIED: aplicó al menos una · SKIPPED: ya estaba al día · FAILED: falló. */
  result: MigrationResult;
  /** Migraciones que se aplicaron en esta ejecución, en orden. */
  appliedMigrations: string[];
  /** Mensaje corto y sin datos de conexión. Solo si falló. */
  error: string | null;
}

/**
 * Revisa que un nombre de schema sea de colegio antes de usarlo en una URL o en SQL.
 * @param schemaName nombre a revisar.
 * @throws Error si no cumple `^tenant_[0-9a-f]{12}$`.
 */
export function assertTenantSchemaName(schemaName: string): void {
  if (!TENANT_SCHEMA_PATTERN.test(schemaName)) {
    throw new Error(`Nombre de schema de colegio inválido: "${schemaName}"`);
  }
}

/**
 * Agrega `?schema=<schema>` a una URL de Postgres sin perder los parámetros que ya traiga.
 * Así le decimos a `prisma migrate deploy` a qué colegio aplicar (ADR 0006).
 * @param url DIRECT_URL.
 * @param schemaName schema del colegio (ya validado).
 * @returns la URL con el schema.
 */
export function withSchema(url: string, schemaName: string): string {
  const parsed = new URL(url);
  parsed.searchParams.set('schema', schemaName);
  return parsed.toString();
}

/**
 * Saca de la salida de `prisma migrate deploy` los nombres de las migraciones aplicadas.
 * Prisma las lista en un árbol, una por línea: `  └─ 20261211220754_tenant_init/`.
 * @param output lo que imprimió el CLI.
 * @returns los nombres en el orden en que aparecen (vacío si no había pendientes).
 */
export function parseAppliedMigrations(output: string): string[] {
  const names: string[] = [];
  for (const match of output.matchAll(/└─ ([0-9A-Za-z_]+)\/\s*$/gm)) {
    names.push(match[1]);
  }
  return names;
}

/**
 * Deja el error en algo corto que se pueda guardar y mostrar.
 * Ojo: Prisma a veces repite la URL de conexión en el error, y esa URL trae la
 * contraseña. Por eso borramos cualquier URL de Postgres antes de guardarlo.
 * @param error lo que se lanzó (puede ser cualquier cosa).
 * @param maxLength largo máximo del mensaje.
 * @returns el mensaje limpio.
 */
export function summarizeMigrationError(error: unknown, maxLength = 300): string {
  let text = error instanceof Error ? error.message : String(error);
  // execFileSync pone la salida del CLI en stdout/stderr del error; ahí está el detalle útil.
  if (typeof error === 'object' && error !== null) {
    const { stdout, stderr } = error as { stdout?: unknown; stderr?: unknown };
    const output = [stdout, stderr].filter((part) => typeof part === 'string' && part.trim());
    if (output.length > 0) text = output.join('\n');
  }
  // El CLI imprime primero líneas de contexto ("Loaded Prisma config…"); lo útil empieza en "Error".
  const errorStart = text.search(/\bError\b/);
  if (errorStart > 0) text = text.slice(errorStart);
  const clean = text
    .replace(/postgres(ql)?:\/\/\S+/gi, '<url oculta>')
    .replace(/\s+/g, ' ')
    .trim();
  return truncate(clean, maxLength);
}

/**
 * Arma la tabla que imprime el runner: `schema | resultado | aplicadas | error`.
 * @param reports un reporte por colegio.
 * @returns las líneas de la tabla, listas para console.log.
 */
export function formatMigrationReport(reports: MigrationReport[]): string[] {
  const header = ['schema', 'resultado', 'aplicadas', 'error'];
  const rows = reports.map((report) => [
    report.schemaName,
    report.result,
    String(report.appliedMigrations.length),
    // En la tabla el error va recortado; el mensaje completo queda en tenant_migration_runs.
    truncate(report.error ?? '', 100),
  ]);
  // Cada columna toma el ancho de su valor más largo para que la tabla se lea alineada.
  const widths = header.map((title, column) =>
    Math.max(title.length, ...rows.map((row) => row[column].length)),
  );
  const line = (cells: string[]) =>
    cells
      .map((cell, column) => cell.padEnd(widths[column]))
      .join(' | ')
      .trimEnd();
  return [line(header), widths.map((width) => '-'.repeat(width)).join('-|-'), ...rows.map(line)];
}

/** Recorta un texto a `max` caracteres, con "…" si se pasó. */
function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * Dice si la ejecución completa debe terminar con error (exit 1).
 * @param reports un reporte por colegio.
 * @returns true si al menos un colegio falló.
 */
export function hasFailures(reports: MigrationReport[]): boolean {
  return reports.some((report) => report.result === 'FAILED');
}
