import { randomUUID } from 'node:crypto';
import http from 'node:http';
import { buildStudents, createCampaignsMock } from './mock-campaigns.mjs';

const PORT = Number(process.env.MOCK_API_PORT || 3001);
const TENANT_ID = '11111111-1111-4111-8111-111111111111';
const TENANT_ID_2 = '22222222-2222-4222-8222-222222222222';
const TENANT_ID_3 = '33333333-3333-4333-8333-333333333333';

const ACCESS_TTL_SECONDS = 900;

/**
 * Usuarios preconfigurados (uno por rol) para debuguear la UI sin base de datos.
 */
const USERS = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'superadmin@nexoedu.local',
    password: 'Nexoedu123!',
    role: 'SUPER_ADMIN',
    tenantId: null,
    tenantName: null,
    mustConsent: false,
    displayName: null,
    requiresGuardianConsent: false,
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    email: 'admin@colegio.edu.co',
    password: 'Nexoedu123!',
    role: 'INSTITUTION_ADMIN',
    tenantId: TENANT_ID,
    tenantName: 'I.E.D. Alexander von Humboldt',
    mustConsent: false,
    displayName: null,
    requiresGuardianConsent: false,
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    email: 'estudiante@colegio.edu.co',
    password: 'Nexoedu123!',
    role: 'STUDENT',
    tenantId: TENANT_ID,
    tenantName: 'I.E.D. Alexander von Humboldt',
    mustConsent: false,
    displayName: 'Valentina Rojas',
    requiresGuardianConsent: true,
    studentId: 's0000000-0000-4000-8000-000000000001',
  },
];

// Catálogos de Barranquilla para los selects de la UI.
const CATALOGS = {
  documentTypes: [
    { code: 'TI', name: 'Tarjeta de Identidad' },
    { code: 'CC', name: 'Cédula de Ciudadanía' },
    { code: 'RC', name: 'Registro Civil' },
    { code: 'CE', name: 'Cédula de Extranjería' },
    { code: 'PPT', name: 'Permiso por Protección Temporal' },
  ],
  genders: [
    { code: 'F', name: 'Femenino' },
    { code: 'M', name: 'Masculino' },
    { code: 'O', name: 'Otro' },
  ],
  grades: [
    { code: '0', name: 'Transición' },
    { code: '1', name: '1°' },
    { code: '2', name: '2°' },
    { code: '3', name: '3°' },
    { code: '4', name: '4°' },
    { code: '5', name: '5°' },
    { code: '6', name: '6°' },
    { code: '7', name: '7°' },
    { code: '8', name: '8°' },
    { code: '9', name: '9°' },
    { code: '10', name: '10°' },
    { code: '11', name: '11°' },
  ],
  localities: [
    { id: 1, code: 'RIO', name: 'Riomar' },
    { id: 2, code: 'NCH', name: 'Norte-Centro Histórico' },
    { id: 3, code: 'SOC', name: 'Suroccidente' },
    { id: 4, code: 'SOR', name: 'Suroriente' },
    { id: 5, code: 'MET', name: 'Metropolitana' },
  ],
  neighborhoods: [
    { id: 101, localityId: 1, code: 'ALT', name: 'Alto Prado' },
    { id: 102, localityId: 1, code: 'VLC', name: 'Villa Carolina' },
    { id: 201, localityId: 2, code: 'PRD', name: 'El Prado' },
    { id: 202, localityId: 2, code: 'BOS', name: 'Boston' },
    { id: 301, localityId: 3, code: 'ALF', name: 'Alfonso López' },
    { id: 302, localityId: 3, code: 'LPC', name: 'La Paz' },
    { id: 401, localityId: 4, code: 'SIM', name: 'Simón Bolívar' },
    { id: 402, localityId: 4, code: 'LNI', name: 'Las Nieves' },
    { id: 501, localityId: 5, code: 'CDL', name: 'Ciudadela 20 de Julio' },
    { id: 502, localityId: 5, code: 'CAY', name: 'Las Cayenas' },
  ],
};

// Estado en memoria.
const accessTokens = new Map();
const refreshTokens = new Map();

let policy = {
  version: 'base-2026-12',
  content:
    'Política de tratamiento de datos personales (Ley 1581 de 2012).\n\n' +
    'La Secretaría de Educación Distrital y la institución educativa recopilan y ' +
    'actualizan los datos académicos y de contacto con fines exclusivamente educativos ' +
    'y de seguimiento a egresados.',
  publishedAt: '2026-12-01T10:00:00.000Z',
  isBaseText: true,
};

const tenants = [
  {
    id: TENANT_ID,
    name: 'I.E.D. Alexander von Humboldt',
    daneCode: '108001000101',
    status: 'ACTIVE',
    locality: { id: 2, name: 'Norte-Centro Histórico' },
    neighborhood: { id: 201, name: 'El Prado' },
    createdAt: '2026-12-05T14:00:00.000Z',
    studentCount: 5,
    schemaVersion: '20261215_init',
    provisioningError: null,
    admins: [
      {
        id: '00000000-0000-4000-8000-000000000002',
        email: 'admin@colegio.edu.co',
        status: 'ACTIVE',
      },
      {
        id: '00000000-0000-4000-8000-000000000099',
        email: 'coordinador@colegio.edu.co',
        status: 'PENDING_ACTIVATION',
      },
    ],
  },
  {
    id: TENANT_ID_2,
    name: 'I.E.D. Sofía Camargo de Lleras',
    daneCode: '108001000202',
    status: 'PROVISIONING',
    locality: { id: 1, name: 'Riomar' },
    neighborhood: { id: 101, name: 'Alto Prado' },
    createdAt: '2026-12-20T09:30:00.000Z',
    studentCount: 0,
    schemaVersion: null,
    provisioningError: null,
    admins: [
      {
        id: '00000000-0000-4000-8000-000000000098',
        email: 'rectoria@sofia.edu.co',
        status: 'PENDING_ACTIVATION',
      },
    ],
  },
  {
    id: TENANT_ID_3,
    name: 'I.E.D. Barrio Simón Bolívar',
    daneCode: '108001000303',
    status: 'ERROR',
    locality: { id: 4, name: 'Suroriente' },
    neighborhood: { id: 401, name: 'Simón Bolívar' },
    createdAt: '2026-12-18T16:15:00.000Z',
    studentCount: 0,
    schemaVersion: null,
    provisioningError: 'Timeout conectando al pooler durante la creación del schema.',
    admins: [
      {
        id: '00000000-0000-4000-8000-000000000097',
        email: 'admin@simonbolivar.edu.co',
        status: 'PENDING_ACTIVATION',
      },
    ],
  },
];

const students = [
  {
    id: 's0000000-0000-4000-8000-000000000001',
    documentTypeCode: 'TI',
    documentNumber: '1043123456',
    firstNames: 'Valentina',
    lastNames: 'Rojas Mendoza',
    birthDate: '2010-05-14',
    genderCode: 'F',
    email: 'estudiante@colegio.edu.co',
    phone: '3001234567',
    address: 'Cra 45 # 72-18',
    localityId: 2,
    neighborhoodId: 201,
    gradeCode: '11',
    groupName: '11A',
    status: 'ACTIVE',
    readyToGraduate: true,
    graduatedAt: null,
    dataUpdatedAt: '2026-12-10T15:00:00.000Z',
    freshness: 'GREEN',
    pendingActivation: false,
  },
  {
    id: 's0000000-0000-4000-8000-000000000002',
    documentTypeCode: 'TI',
    documentNumber: '1045987654',
    firstNames: 'Mateo',
    lastNames: 'Acosta Herrera',
    birthDate: '2011-08-22',
    genderCode: 'M',
    email: 'mateo.acosta@colegio.edu.co',
    phone: '3017654321',
    address: 'Calle 74 # 50-12',
    localityId: 1,
    neighborhoodId: 102,
    gradeCode: '10',
    groupName: '10B',
    status: 'ACTIVE',
    readyToGraduate: false,
    graduatedAt: null,
    dataUpdatedAt: '2026-08-01T12:00:00.000Z',
    freshness: 'YELLOW',
    pendingActivation: true,
  },
  {
    id: 's0000000-0000-4000-8000-000000000003',
    documentTypeCode: 'CC',
    documentNumber: '1042112233',
    firstNames: 'Camila',
    lastNames: 'De la Hoz Pérez',
    birthDate: '2007-02-10',
    genderCode: 'F',
    email: 'camila.delahoz@colegio.edu.co',
    phone: '3102223344',
    address: 'Calle 30 # 18-40',
    localityId: 4,
    neighborhoodId: 402,
    gradeCode: '11',
    groupName: '11B',
    status: 'ALUMNI',
    readyToGraduate: false,
    graduatedAt: '2025-11-30T18:00:00.000Z',
    dataUpdatedAt: '2026-02-15T10:00:00.000Z',
    freshness: 'RED',
    pendingActivation: false,
  },
  {
    id: 's0000000-0000-4000-8000-000000000004',
    documentTypeCode: 'TI',
    documentNumber: '1044556677',
    firstNames: 'Santiago',
    lastNames: 'Gutiérrez Polo',
    birthDate: '2012-11-03',
    genderCode: 'M',
    email: 'santiago.gutierrez@colegio.edu.co',
    phone: null,
    address: null,
    localityId: 3,
    neighborhoodId: 301,
    gradeCode: '9',
    groupName: '9A',
    status: 'ACTIVE',
    readyToGraduate: false,
    graduatedAt: null,
    dataUpdatedAt: null,
    freshness: 'RED',
    pendingActivation: true,
  },
  {
    id: 's0000000-0000-4000-8000-000000000005',
    documentTypeCode: 'TI',
    documentNumber: '1048334455',
    firstNames: 'Lucía',
    lastNames: 'Vargas Navarro',
    birthDate: '2011-03-19',
    genderCode: 'F',
    email: 'lucia.vargas@colegio.edu.co',
    phone: '3159988776',
    address: 'Cra 21 # 45-10',
    localityId: 5,
    neighborhoodId: 501,
    gradeCode: '10',
    groupName: '10A',
    status: 'INACTIVE',
    readyToGraduate: false,
    graduatedAt: null,
    dataUpdatedAt: '2026-11-01T09:00:00.000Z',
    freshness: 'GREEN',
    pendingActivation: false,
  },
];

// Más estudiantes, para que la paginación y las cifras de las campañas tengan qué mostrar.
students.push(...buildStudents(42));
tenants[0].studentCount = students.length;

const imports = [
  {
    id: 'i0000000-0000-4000-8000-000000000001',
    fileName: 'estudiantes_grado_11_2026.xlsx',
    status: 'IMPORTED',
    totalRows: 42,
    errorCount: 0,
    newCount: 35,
    updateCount: 7,
    importedCount: 42,
    invitationsPending: 0,
    uploadedByUserId: '00000000-0000-4000-8000-000000000002',
    uploadedByEmail: 'admin@colegio.edu.co',
    createdAt: '2026-12-12T10:15:00.000Z',
    validatedAt: '2026-12-12T10:15:02.000Z',
    finishedAt: '2026-12-12T10:16:00.000Z',
    invitationsSent: 35,
    invitationsSentAt: '2026-12-12T10:16:01.000Z',
    errors: [],
  },
  {
    id: 'i0000000-0000-4000-8000-000000000002',
    fileName: 'nuevos_ingresos_dic.csv',
    status: 'VALID',
    totalRows: 12,
    errorCount: 0,
    newCount: 10,
    updateCount: 2,
    importedCount: 0,
    invitationsPending: null,
    uploadedByUserId: '00000000-0000-4000-8000-000000000002',
    uploadedByEmail: 'admin@colegio.edu.co',
    createdAt: '2026-12-20T14:20:00.000Z',
    validatedAt: '2026-12-20T14:20:01.000Z',
    finishedAt: null,
    invitationsSent: null,
    invitationsSentAt: null,
    errors: [],
  },
  {
    id: 'i0000000-0000-4000-8000-000000000003',
    fileName: 'listado_con_errores.xlsx',
    status: 'INVALID',
    totalRows: 15,
    errorCount: 2,
    newCount: 0,
    updateCount: 0,
    importedCount: 0,
    invitationsPending: null,
    uploadedByUserId: '00000000-0000-4000-8000-000000000002',
    uploadedByEmail: 'admin@colegio.edu.co',
    createdAt: '2026-12-19T11:00:00.000Z',
    validatedAt: '2026-12-19T11:00:01.000Z',
    finishedAt: '2026-12-19T11:00:01.000Z',
    invitationsSent: null,
    invitationsSentAt: null,
    errors: [
      {
        rowNumber: 3,
        column: 'numero_documento',
        code: 'DOCUMENT_IN_OTHER_SCHOOL',
        message: 'El documento ya pertenece a un estudiante de otro colegio.',
      },
      {
        rowNumber: 7,
        column: 'barrio',
        code: 'NEIGHBORHOOD_NOT_IN_LOCALITY',
        message: 'El barrio Alto Prado no pertenece a la localidad Suroriente.',
      },
    ],
  },
];

function toSessionUser(user) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    tenantId: user.tenantId,
    tenantName: user.tenantName,
    mustConsent: user.mustConsent,
    displayName: user.displayName,
  };
}

function issueSession(user) {
  const accessToken = `mock-access-${randomUUID()}`;
  const refreshToken = `mock-refresh-${randomUUID()}`;
  accessTokens.set(accessToken, user.id);
  refreshTokens.set(refreshToken, user.id);
  return {
    refreshToken,
    body: {
      accessToken,
      expiresIn: ACCESS_TTL_SECONDS,
      user: toSessionUser(user),
    },
  };
}

function parseCookies(cookieHeader) {
  const result = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

function sendJson(res, status, data, extraHeaders = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...extraHeaders,
  });
  res.end(payload);
}

function sendError(res, statusCode, code, message, details) {
  sendJson(res, statusCode, {
    statusCode,
    code,
    message,
    correlationId: `mock-${randomUUID().slice(0, 8)}`,
    ...(details !== undefined ? { details } : {}),
  });
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJsonBody(req) {
  const buf = await readBody(req);
  if (buf.length === 0) return {};
  return JSON.parse(buf.toString('utf8'));
}

function authenticate(req) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  const userId = accessTokens.get(token);
  if (!userId) return null;
  return USERS.find((u) => u.id === userId) ?? null;
}

function requireRole(res, user, allowedRoles) {
  if (!user) {
    sendError(res, 401, 'UNAUTHORIZED', 'Tu sesión venció o no has iniciado sesión.');
    return false;
  }
  if (!allowedRoles.includes(user.role)) {
    sendError(res, 403, 'FORBIDDEN', 'No tienes permiso para realizar esta acción.');
    return false;
  }
  return true;
}

function paginate(items, url) {
  const page = Math.max(1, Number(url.searchParams.get('page') || 1));
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize') || 20)));
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    total: items.length,
    page,
    pageSize,
  };
}

function toStudentListItem(s) {
  return {
    id: s.id,
    documentTypeCode: s.documentTypeCode,
    documentNumber: s.documentNumber,
    firstNames: s.firstNames,
    lastNames: s.lastNames,
    gradeCode: s.gradeCode,
    groupName: s.groupName,
    status: s.status,
    dataUpdatedAt: s.dataUpdatedAt,
    freshness: s.freshness,
    pendingActivation: s.pendingActivation,
  };
}

function toTenantSummary(t) {
  return {
    id: t.id,
    name: t.name,
    daneCode: t.daneCode,
    status: t.status,
    locality: t.locality,
    createdAt: t.createdAt,
  };
}

function toImportSummary(b) {
  const { errors: _errors, ...summary } = b;
  return summary;
}

const handleCampaigns = createCampaignsMock({
  students,
  tenants,
  schoolId: TENANT_ID,
  sendJson,
  sendError,
  requireRole,
  paginate,
  readBody,
  readJsonBody,
});

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const { pathname } = url;
  const method = req.method || 'GET';

  try {
    // --- Salud ---
    if (method === 'GET' && pathname === '/health') {
      return sendJson(res, 200, { status: 'ok', mode: 'mock' });
    }

    // --- Auth ---
    if (method === 'POST' && pathname === '/auth/login') {
      const body = await readJsonBody(req);
      const email = String(body.email || '')
        .trim()
        .toLowerCase();
      const password = String(body.password || '');
      const user = USERS.find((u) => u.email === email && u.password === password);
      if (!user) {
        return sendError(res, 401, 'INVALID_CREDENTIALS', 'Correo o contraseña incorrectos.');
      }
      const session = issueSession(user);
      return sendJson(res, 200, session.body, {
        'Set-Cookie': `nx_refresh=${encodeURIComponent(session.refreshToken)}; Path=/; HttpOnly; SameSite=Strict`,
      });
    }

    if (method === 'POST' && pathname === '/auth/refresh') {
      const cookies = parseCookies(req.headers.cookie);
      const oldToken = cookies.nx_refresh;
      const userId = oldToken ? refreshTokens.get(oldToken) : null;
      const user = userId ? USERS.find((u) => u.id === userId) : null;
      if (!user) {
        return sendError(res, 401, 'UNAUTHORIZED', 'No pudimos renovar tu sesión.');
      }
      refreshTokens.delete(oldToken);
      const session = issueSession(user);
      return sendJson(res, 200, session.body, {
        'Set-Cookie': `nx_refresh=${encodeURIComponent(session.refreshToken)}; Path=/; HttpOnly; SameSite=Strict`,
      });
    }

    if (method === 'POST' && pathname === '/auth/logout') {
      const auth = req.headers.authorization;
      if (auth && auth.startsWith('Bearer ')) {
        accessTokens.delete(auth.slice(7).trim());
      }
      const cookies = parseCookies(req.headers.cookie);
      if (cookies.nx_refresh) {
        refreshTokens.delete(cookies.nx_refresh);
      }
      res.writeHead(204, {
        'Set-Cookie': 'nx_refresh=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict',
      });
      return res.end();
    }

    if (method === 'GET' && pathname.startsWith('/auth/activation/')) {
      const token = decodeURIComponent(pathname.slice('/auth/activation/'.length));
      if (token === 'expired') {
        return sendError(res, 410, 'TOKEN_EXPIRED_OR_USED', 'Este enlace ya venció o fue usado.');
      }
      return sendJson(res, 200, {
        email: 'estudiante@colegio.edu.co',
        requiresGuardianConsent: true,
      });
    }

    if (method === 'POST' && pathname === '/auth/activate') {
      const body = await readJsonBody(req);
      if (body.token === 'expired') {
        return sendError(res, 410, 'TOKEN_EXPIRED_OR_USED', 'Este enlace ya venció o fue usado.');
      }
      const studentUser = USERS.find((u) => u.role === 'STUDENT');
      studentUser.mustConsent = true;
      const session = issueSession(studentUser);
      return sendJson(res, 200, session.body, {
        'Set-Cookie': `nx_refresh=${encodeURIComponent(session.refreshToken)}; Path=/; HttpOnly; SameSite=Strict`,
      });
    }

    // Desde aquí todo requiere sesión.
    const user = authenticate(req);

    // --- Catálogos ---
    if (method === 'GET' && pathname === '/catalogs') {
      if (!requireRole(res, user, ['SUPER_ADMIN', 'INSTITUTION_ADMIN', 'STUDENT'])) return;
      return sendJson(res, 200, CATALOGS);
    }

    // --- Colegios (SUPER_ADMIN) ---
    if (method === 'GET' && pathname === '/tenants') {
      if (!requireRole(res, user, ['SUPER_ADMIN'])) return;
      const search = (url.searchParams.get('search') || '').trim().toLowerCase();
      const status = url.searchParams.get('status') || '';
      const localityId = url.searchParams.get('localityId');

      const filtered = tenants.filter((t) => {
        if (status && t.status !== status) return false;
        if (localityId && t.locality.id !== Number(localityId)) return false;
        if (
          search &&
          !t.name.toLowerCase().includes(search) &&
          !t.daneCode.toLowerCase().includes(search)
        ) {
          return false;
        }
        return true;
      });
      return sendJson(res, 200, paginate(filtered.map(toTenantSummary), url));
    }

    if (method === 'POST' && pathname === '/tenants') {
      if (!requireRole(res, user, ['SUPER_ADMIN'])) return;
      const body = await readJsonBody(req);
      if (tenants.some((t) => t.daneCode === body.daneCode)) {
        return sendError(res, 409, 'CONFLICT', 'Ya existe un colegio con ese código DANE.');
      }
      const neighborhood = CATALOGS.neighborhoods.find((n) => n.id === Number(body.neighborhoodId));
      const locality = CATALOGS.localities.find((l) => l.id === neighborhood?.localityId) || {
        id: 1,
        name: 'Riomar',
      };
      const created = {
        id: randomUUID(),
        name: body.name,
        daneCode: body.daneCode,
        status: 'PROVISIONING',
        locality: { id: locality.id, name: locality.name },
        neighborhood: { id: neighborhood?.id || 101, name: neighborhood?.name || 'Alto Prado' },
        createdAt: new Date().toISOString(),
        studentCount: 0,
        schemaVersion: null,
        provisioningError: null,
        admins: [
          {
            id: randomUUID(),
            email: String(body.adminEmail || '').toLowerCase(),
            status: 'PENDING_ACTIVATION',
          },
        ],
      };
      tenants.unshift(created);
      // Simula que el provisioning termina en 4 segundos.
      setTimeout(() => {
        created.status = 'ACTIVE';
        created.schemaVersion = '20261221_init';
      }, 4000);
      return sendJson(res, 202, toTenantSummary(created));
    }

    const tenantMatch = /^\/tenants\/([^/]+)$/.exec(pathname);
    if (method === 'GET' && tenantMatch) {
      if (!requireRole(res, user, ['SUPER_ADMIN'])) return;
      const tenant = tenants.find((t) => t.id === decodeURIComponent(tenantMatch[1]));
      if (!tenant) return sendError(res, 404, 'NOT_FOUND', 'No encontramos ese colegio.');
      return sendJson(res, 200, tenant);
    }

    const retryProvMatch = /^\/tenants\/([^/]+)\/retry-provisioning$/.exec(pathname);
    if (method === 'POST' && retryProvMatch) {
      if (!requireRole(res, user, ['SUPER_ADMIN'])) return;
      const tenant = tenants.find((t) => t.id === decodeURIComponent(retryProvMatch[1]));
      if (!tenant) return sendError(res, 404, 'NOT_FOUND', 'No encontramos ese colegio.');
      if (tenant.status !== 'ERROR') {
        return sendError(res, 409, 'CONFLICT', 'El colegio no está en estado ERROR.');
      }
      tenant.status = 'PROVISIONING';
      tenant.provisioningError = null;
      setTimeout(() => {
        tenant.status = 'ACTIVE';
        tenant.schemaVersion = '20261221_init';
      }, 3000);
      return sendJson(res, 202, toTenantSummary(tenant));
    }

    const addAdminMatch = /^\/tenants\/([^/]+)\/admins$/.exec(pathname);
    if (method === 'POST' && addAdminMatch) {
      if (!requireRole(res, user, ['SUPER_ADMIN'])) return;
      const tenant = tenants.find((t) => t.id === decodeURIComponent(addAdminMatch[1]));
      if (!tenant) return sendError(res, 404, 'NOT_FOUND', 'No encontramos ese colegio.');
      const body = await readJsonBody(req);
      const email = String(body.email || '')
        .trim()
        .toLowerCase();
      if (tenant.admins.some((a) => a.email === email)) {
        return sendError(res, 409, 'EMAIL_TAKEN', 'Ese correo ya tiene una cuenta.');
      }
      const admin = { id: randomUUID(), email, status: 'PENDING_ACTIVATION' };
      tenant.admins.push(admin);
      return sendJson(res, 201, admin);
    }

    const patchAdminMatch = /^\/tenants\/([^/]+)\/admins\/([^/]+)$/.exec(pathname);
    if (method === 'PATCH' && patchAdminMatch) {
      if (!requireRole(res, user, ['SUPER_ADMIN'])) return;
      const tenant = tenants.find((t) => t.id === decodeURIComponent(patchAdminMatch[1]));
      const admin = tenant?.admins.find((a) => a.id === decodeURIComponent(patchAdminMatch[2]));
      if (!admin) return sendError(res, 404, 'NOT_FOUND', 'No encontramos ese administrador.');
      const body = await readJsonBody(req);
      admin.status = body.status;
      return sendJson(res, 200, admin);
    }

    // --- Campañas, seguimiento, Mis campañas y graduación ---
    if (await handleCampaigns(req, res, url, user)) return;

    // --- Estudiantes (INSTITUTION_ADMIN) ---
    if (method === 'GET' && pathname === '/students') {
      if (!requireRole(res, user, ['INSTITUTION_ADMIN'])) return;
      const search = (url.searchParams.get('search') || '').trim().toLowerCase();
      const grade = url.searchParams.get('grade') || '';
      const status = url.searchParams.get('status') || '';
      const freshness = url.searchParams.get('freshness') || '';

      const filtered = students.filter((s) => {
        if (status) {
          if (s.status !== status) return false;
        } else if (s.status === 'INACTIVE') {
          return false;
        }
        if (grade && s.gradeCode !== grade) return false;
        if (freshness && s.freshness !== freshness) return false;
        if (search) {
          const fullName = `${s.firstNames} ${s.lastNames}`.toLowerCase();
          if (!fullName.includes(search) && !s.documentNumber.toLowerCase().includes(search)) {
            return false;
          }
        }
        return true;
      });
      // Como la API: primero los activos, después los egresados, cada grupo por apellido.
      const rank = { ACTIVE: 0, ALUMNI: 1, INACTIVE: 2 };
      filtered.sort(
        (a, b) => rank[a.status] - rank[b.status] || a.lastNames.localeCompare(b.lastNames, 'es'),
      );
      return sendJson(res, 200, paginate(filtered.map(toStudentListItem), url));
    }

    if (method === 'POST' && pathname === '/students') {
      if (!requireRole(res, user, ['INSTITUTION_ADMIN'])) return;
      const body = await readJsonBody(req);
      if (students.some((s) => s.documentNumber === body.documentNumber)) {
        return sendError(
          res,
          409,
          'STUDENT_DOCUMENT_TAKEN',
          'Ya existe un estudiante con ese número de documento.',
        );
      }
      const created = {
        id: randomUUID(),
        documentTypeCode: body.documentTypeCode,
        documentNumber: body.documentNumber,
        firstNames: body.firstNames,
        lastNames: body.lastNames,
        birthDate: body.birthDate,
        genderCode: body.genderCode,
        email: String(body.email || '').toLowerCase(),
        phone: body.phone ?? null,
        address: body.address ?? null,
        localityId: Number(body.localityId),
        neighborhoodId: Number(body.neighborhoodId),
        gradeCode: body.gradeCode,
        groupName: body.groupName ?? null,
        status: 'ACTIVE',
        readyToGraduate: Boolean(body.readyToGraduate),
        graduatedAt: null,
        dataUpdatedAt: new Date().toISOString(),
        freshness: 'GREEN',
        pendingActivation: true,
      };
      students.unshift(created);
      return sendJson(res, 201, created);
    }

    const resendMatch = /^\/students\/([^/]+)\/resend-invitation$/.exec(pathname);
    if (method === 'POST' && resendMatch) {
      if (!requireRole(res, user, ['INSTITUTION_ADMIN'])) return;
      const student = students.find((s) => s.id === decodeURIComponent(resendMatch[1]));
      if (!student) return sendError(res, 404, 'NOT_FOUND', 'Estudiante no encontrado.');
      if (!student.pendingActivation) {
        return sendError(res, 410, 'TOKEN_EXPIRED_OR_USED', 'La cuenta ya fue activada.');
      }
      res.writeHead(204);
      return res.end();
    }

    const studentMatch = /^\/students\/([^/]+)$/.exec(pathname);
    if (method === 'GET' && studentMatch) {
      if (!requireRole(res, user, ['INSTITUTION_ADMIN'])) return;
      const student = students.find((s) => s.id === decodeURIComponent(studentMatch[1]));
      if (!student) return sendError(res, 404, 'NOT_FOUND', 'Estudiante no encontrado.');
      return sendJson(res, 200, student);
    }

    if (method === 'PATCH' && studentMatch) {
      if (!requireRole(res, user, ['INSTITUTION_ADMIN'])) return;
      const student = students.find((s) => s.id === decodeURIComponent(studentMatch[1]));
      if (!student) return sendError(res, 404, 'NOT_FOUND', 'Estudiante no encontrado.');
      const body = await readJsonBody(req);
      if (body.gradeCode !== undefined) student.gradeCode = body.gradeCode;
      if (body.status !== undefined) student.status = body.status;
      if (body.groupName !== undefined) student.groupName = body.groupName;
      if (body.readyToGraduate !== undefined) student.readyToGraduate = body.readyToGraduate;
      student.dataUpdatedAt = new Date().toISOString();
      student.freshness = 'GREEN';
      return sendJson(res, 200, student);
    }

    // --- Perfil del propio estudiante (STUDENT) ---
    if (method === 'GET' && pathname === '/me/student') {
      if (!requireRole(res, user, ['STUDENT'])) return;
      if (user.mustConsent) {
        return sendError(
          res,
          403,
          'CONSENT_REQUIRED',
          'Debes aceptar la política de datos vigente para continuar.',
        );
      }
      const student = students.find((s) => s.id === user.studentId) || students[0];
      return sendJson(res, 200, student);
    }

    // --- Cargas masivas (INSTITUTION_ADMIN) ---
    if (method === 'GET' && pathname === '/imports') {
      if (!requireRole(res, user, ['INSTITUTION_ADMIN'])) return;
      const status = url.searchParams.get('status') || '';
      const search = (url.searchParams.get('search') || '').trim().toLowerCase();
      const filtered = imports.filter((b) => {
        if (status && b.status !== status) return false;
        if (search && !b.fileName.toLowerCase().includes(search)) return false;
        return true;
      });
      return sendJson(res, 200, paginate(filtered.map(toImportSummary), url));
    }

    if (method === 'GET' && pathname === '/imports/template') {
      if (!requireRole(res, user, ['INSTITUTION_ADMIN'])) return;
      const format = url.searchParams.get('format') === 'xlsx' ? 'xlsx' : 'csv';
      const csv =
        'tipo_documento,numero_documento,nombres,apellidos,fecha_nacimiento,genero,correo,telefono,direccion,localidad,barrio,grado,grupo,por_graduarse\n' +
        'TI,1043123456,Ana María,Pérez Gómez,2010-05-03,F,ana.perez@example.com,3001234567,Calle 45 # 12-34,Suroccidente,Alfonso López,11,11A,NO\n';
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="plantilla-estudiantes.${format === 'xlsx' ? 'csv' : 'csv'}"`,
      });
      return res.end(csv);
    }

    if (method === 'POST' && pathname === '/imports') {
      if (!requireRole(res, user, ['INSTITUTION_ADMIN'])) return;
      const raw = (await readBody(req)).toString('latin1');
      const nameMatch = /filename="([^"]+)"/i.exec(raw);
      const fileName = nameMatch?.[1] || 'carga_estudiantes.csv';
      const isInvalid = /error|invalid/i.test(fileName);
      const now = new Date().toISOString();
      const created = {
        id: randomUUID(),
        fileName,
        status: isInvalid ? 'INVALID' : 'VALID',
        totalRows: 10,
        errorCount: isInvalid ? 1 : 0,
        newCount: isInvalid ? 0 : 8,
        updateCount: isInvalid ? 0 : 2,
        importedCount: 0,
        invitationsPending: null,
        uploadedByUserId: user.id,
        uploadedByEmail: user.email,
        createdAt: now,
        validatedAt: now,
        finishedAt: isInvalid ? now : null,
        invitationsSent: null,
        invitationsSentAt: null,
        errors: isInvalid
          ? [
              {
                rowNumber: 2,
                column: 'correo',
                code: 'EMAIL_TAKEN',
                message: 'El correo ya lo usa otra cuenta.',
              },
            ]
          : [],
      };
      imports.unshift(created);
      return sendJson(res, 201, created);
    }

    const importErrorsMatch = /^\/imports\/([^/]+)\/errors\.csv$/.exec(pathname);
    if (method === 'GET' && importErrorsMatch) {
      if (!requireRole(res, user, ['INSTITUTION_ADMIN'])) return;
      const batch = imports.find((b) => b.id === decodeURIComponent(importErrorsMatch[1]));
      if (!batch) return sendError(res, 404, 'NOT_FOUND', 'Lote no encontrado.');
      const rows = [
        'fila,columna,codigo,mensaje',
        ...batch.errors.map(
          (e) =>
            `${e.rowNumber},"${e.column ?? ''}",${e.code},"${e.message.replaceAll('"', '""')}"`,
        ),
      ].join('\n');
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="errores.csv"',
      });
      return res.end(rows);
    }

    const importConfirmMatch = /^\/imports\/([^/]+)\/confirm$/.exec(pathname);
    if (method === 'POST' && importConfirmMatch) {
      if (!requireRole(res, user, ['INSTITUTION_ADMIN'])) return;
      const batch = imports.find((b) => b.id === decodeURIComponent(importConfirmMatch[1]));
      if (!batch) return sendError(res, 404, 'NOT_FOUND', 'Lote no encontrado.');
      if (batch.status !== 'VALID') {
        return sendError(res, 409, 'IMPORT_NOT_CONFIRMABLE', 'El lote ya no está en estado VALID.');
      }
      const now = new Date().toISOString();
      batch.status = 'IMPORTED';
      batch.importedCount = batch.totalRows;
      batch.invitationsPending = 0;
      batch.invitationsSent = batch.newCount;
      batch.invitationsSentAt = now;
      batch.finishedAt = now;
      return sendJson(res, 200, toImportSummary(batch));
    }

    const importRetryMatch = /^\/imports\/([^/]+)\/retry$/.exec(pathname);
    if (method === 'POST' && importRetryMatch) {
      if (!requireRole(res, user, ['INSTITUTION_ADMIN'])) return;
      const batch = imports.find((b) => b.id === decodeURIComponent(importRetryMatch[1]));
      if (!batch) return sendError(res, 404, 'NOT_FOUND', 'Lote no encontrado.');
      batch.status = 'IMPORTED';
      batch.importedCount = batch.totalRows;
      batch.finishedAt = new Date().toISOString();
      return sendJson(res, 200, toImportSummary(batch));
    }

    const importDetailMatch = /^\/imports\/([^/]+)$/.exec(pathname);
    if (method === 'GET' && importDetailMatch) {
      if (!requireRole(res, user, ['INSTITUTION_ADMIN'])) return;
      const batch = imports.find((b) => b.id === decodeURIComponent(importDetailMatch[1]));
      if (!batch) return sendError(res, 404, 'NOT_FOUND', 'Lote no encontrado.');
      return sendJson(res, 200, batch);
    }

    // --- Consentimiento ---
    if (method === 'GET' && pathname === '/consents/current-policy') {
      if (!requireRole(res, user, ['INSTITUTION_ADMIN', 'STUDENT'])) return;
      return sendJson(res, 200, policy);
    }

    if (method === 'PUT' && pathname === '/consents/policy') {
      if (!requireRole(res, user, ['INSTITUTION_ADMIN'])) return;
      const body = await readJsonBody(req);
      const content = String(body.content || '').trim();
      if (!content) {
        return sendError(res, 400, 'VALIDATION_FAILED', 'El texto de la política es obligatorio.');
      }
      policy = {
        version: `v-${Date.now()}`,
        content,
        publishedAt: new Date().toISOString(),
        isBaseText: false,
      };
      // Al publicar nueva política, los estudiantes vuelven a tener que aceptarla.
      for (const u of USERS) {
        if (u.role === 'STUDENT') u.mustConsent = true;
      }
      return sendJson(res, 200, policy);
    }

    if (method === 'GET' && pathname === '/consents/me') {
      if (!requireRole(res, user, ['STUDENT'])) return;
      return sendJson(res, 200, {
        mustConsent: user.mustConsent,
        requiresGuardianConsent: Boolean(user.requiresGuardianConsent),
      });
    }

    if (method === 'POST' && pathname === '/consents') {
      if (!requireRole(res, user, ['STUDENT'])) return;
      user.mustConsent = false;
      return sendJson(res, 201, {
        mustConsent: false,
        requiresGuardianConsent: Boolean(user.requiresGuardianConsent),
      });
    }

    return sendError(
      res,
      404,
      'NOT_FOUND',
      `Ruta no implementada en mock-api: ${method} ${pathname}`,
    );
  } catch (error) {
    console.error('[mock-api]', error);
    return sendError(res, 500, 'INTERNAL_ERROR', 'Error interno en el servidor mock.');
  }
});

server.listen(PORT, () => {
  console.log(`\n[mock-api] Escuchando en http://localhost:${PORT}`);
  console.log('[mock-api] Sesiones disponibles (clave para todas: Nexoedu123!):');
  for (const u of USERS) {
    console.log(`  - ${u.role.padEnd(18)} ${u.email}`);
  }
  console.log('');
});
