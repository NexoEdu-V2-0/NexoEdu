import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { PasswordHasher } from '../../src/core/auth/password-hasher';
import type { TestApp } from './app';
import { waitUntilProvisioned } from './db';

/** Cuenta con la que se puede iniciar sesión en las pruebas. */
export interface TestAccount {
  userId: string;
  email: string;
  password: string;
}

/** Colegio listo para usar, con su primer admin ya activado. */
export interface TestSchool {
  id: string;
  name: string;
  schemaName: string;
  admin: TestAccount;
}

/** Contraseña al azar para cada cuenta de prueba (nunca una fija en el repo). */
const randomPassword = () => `Prueba-${randomBytes(9).toString('base64url')}1!`;

/**
 * Crea un superadmin activo directo en la base (así lo hace el seed).
 * @returns sus credenciales para `loginAs`.
 */
export async function createSuperAdmin(ctx: TestApp): Promise<TestAccount> {
  const email = `sa-${randomUUID().slice(0, 8)}@example.test`;
  const password = randomPassword();
  const user = await ctx.db.user.create({
    data: {
      email,
      isSuperAdmin: true,
      status: 'ACTIVE',
      passwordHash: await new PasswordHasher().hash(password),
    },
  });
  return { userId: user.id, email, password };
}

/**
 * Inicia sesión por el endpoint real y devuelve la cabecera Authorization.
 * @throws Error si el login no responde 200.
 */
export async function loginAs(ctx: TestApp, account: TestAccount): Promise<string> {
  const response = await ctx
    .api()
    .post('/auth/login')
    .send({ email: account.email, password: account.password });
  if (response.status !== 200) {
    throw new Error(`No se pudo iniciar sesión como ${account.email}: ${response.status}`);
  }
  return `Bearer ${response.body.accessToken as string}`;
}

/**
 * Registra un colegio con el `POST /tenants` real (HU-22), espera a que quede
 * ACTIVE y activa a su admin con una contraseña.
 * @param superAdmin cabecera Authorization de un superadmin.
 * @param label letra o nombre corto para reconocerlo ("A", "B").
 * @throws Error si el alta o el provisioning fallan.
 */
export async function createSchoolWithAdmin(
  ctx: TestApp,
  superAdmin: string,
  label: string,
): Promise<TestSchool> {
  const neighborhood = await ctx.db.neighborhood.findFirstOrThrow({ where: { isActive: true } });
  const adminEmail = `admin-${label.toLowerCase()}-${randomUUID().slice(0, 8)}@example.test`;
  const response = await ctx
    .api()
    .post('/tenants')
    .set('Authorization', superAdmin)
    .send({
      name: `Colegio de prueba ${label}`,
      daneCode: String(randomInt(100_000_000_000, 999_999_999_999)),
      neighborhoodId: neighborhood.id,
      adminEmail,
    });
  if (response.status !== 202) {
    throw new Error(`No se pudo crear el colegio ${label}: ${response.status}`);
  }

  const tenant = await waitUntilProvisioned(ctx, response.body.id as string);
  if (tenant.status !== 'ACTIVE') throw new Error(`El colegio ${label} quedó en ${tenant.status}`);

  // TODO(HU-14, S2): activar con el enlace de la invitación cuando exista el
  // endpoint de activación. Por ahora la dejamos activa directo en la base.
  const password = randomPassword();
  const admin = await ctx.db.user.update({
    where: { email: adminEmail },
    data: { status: 'ACTIVE', passwordHash: await new PasswordHasher().hash(password) },
  });

  return {
    id: tenant.id,
    name: tenant.name,
    schemaName: tenant.schemaName,
    admin: { userId: admin.id, email: adminEmail, password },
  };
}

/**
 * Inserta un estudiante ficticio en el schema del colegio.
 * TODO(HU-27, S2): crearlo con `POST /students` cuando exista, para que
 * también quede su registro en `public.student_profiles`.
 * @param overrides campos a cambiar (por ejemplo, el nombre).
 * @returns el id del estudiante.
 */
export async function createStudent(
  ctx: TestApp,
  school: TestSchool,
  overrides: { firstNames?: string; lastNames?: string } = {},
): Promise<string> {
  const neighborhood = await ctx.db.neighborhood.findFirstOrThrow({ where: { isActive: true } });
  const student = await ctx.tenants.forSchema(school.schemaName).student.create({
    data: {
      userId: randomUUID(),
      documentTypeCode: 'TI',
      documentNumber: String(randomInt(1_000_000_000, 9_999_999_999)),
      firstNames: overrides.firstNames ?? 'Estudiante',
      lastNames: overrides.lastNames ?? `de ${school.name}`,
      birthDate: new Date('2012-05-10'),
      genderCode: 'F',
      email: `est-${randomUUID().slice(0, 8)}@example.test`,
      localityId: neighborhood.localityId,
      neighborhoodId: neighborhood.id,
      gradeCode: '9',
    },
    select: { id: true },
  });
  return student.id;
}
