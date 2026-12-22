import { randomUUID } from 'node:crypto';

/**
 * Campañas, seguimiento, Mis campañas y graduación para `mock-api.mjs`.
 *
 * Repite las reglas de la API que se notan en la pantalla (tope de 20, campaña
 * empezada, 24 horas del recordatorio) y calcula las cifras con los estudiantes
 * del mock, así que lo que hace el estudiante se ve en el seguimiento del admin.
 * Todo vive en memoria: al reiniciar vuelve a los datos de ejemplo.
 */

const DAY_MS = 86_400_000;
const MAX_OPEN = 20;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const OCCUPATION = ['occupationStatus', 'occupationPlace', 'occupationSince'];
const STARTED_MESSAGE =
  'La campaña ya empezó: no se pueden cambiar el inicio, los criterios ni el alcance.';

const bogotaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' });
const toDay = (date) => bogotaDay.format(new Date(date));

/** Inicio o fin (`end`) de un día de Bogotá, contado en días desde hoy. */
function dayFromNow(days, end = false) {
  const day = toDay(Date.now() + days * DAY_MS);
  return new Date(`${day}T${end ? '23:59:59' : '00:00:00'}-05:00`).toISOString();
}

const cover = (background, shapes) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 434 112" preserveAspectRatio="xMidYMid slice"><rect width="434" height="112" fill="${background}"/>${shapes}</svg>`,
  )}`;

const COVERS = {
  blue: cover(
    '#142334',
    '<circle cx="355" cy="30" r="84" fill="#1f7a3a"/><circle cx="355" cy="30" r="52" fill="#4fb96c"/><circle cx="65" cy="110" r="40" fill="none" stroke="#f2c230" stroke-width="8"/>',
  ),
  green: cover(
    '#1f7a3a',
    '<circle cx="80" cy="20" r="62" fill="none" stroke="#cce8d4" stroke-width="6"/><circle cx="338" cy="102" r="54" fill="#142334"/><circle cx="338" cy="102" r="24" fill="#f2c230"/>',
  ),
  yellow: cover(
    '#fff3b8',
    '<circle cx="75" cy="67" r="46" fill="#1f7a3a"/><circle cx="75" cy="67" r="18" fill="#fff3b8"/><circle cx="355" cy="70" r="98" fill="#142334"/><circle cx="355" cy="56" r="35" fill="#4fb96c"/>',
  ),
};

function campaign(overrides) {
  return {
    id: randomUUID(),
    origin: 'INSTITUTIONAL',
    isSystemCampaign: false,
    status: 'ACTIVE',
    criteria: {},
    fieldsToUpdate: ['email', 'phone', 'address'],
    emailMessage: 'Gracias por mantener tus datos al día.',
    imageUrl: null,
    ...overrides,
  };
}

function sampleCampaigns(tenantIds) {
  const district = { origin: 'DISTRICT', scope: 'ALL', scopeLocalityIds: [], scopeTenantIds: [] };
  return [
    campaign({
      title: 'Graduados',
      description: 'Confirma tus datos de contacto antes de graduarte para no perder el vínculo.',
      isSystemCampaign: true,
      startsAt: dayFromNow(-30),
      endsAt: null,
      criteria: { grades: ['11'], statuses: ['ACTIVE'], readyToGraduate: true },
    }),
    campaign({
      title: 'Actualización de contacto 2026',
      description:
        'Revisa tu correo, teléfono y dirección para que el colegio y la Secretaría puedan encontrarte.',
      startsAt: dayFromNow(-9),
      endsAt: dayFromNow(41, true),
      criteria: { grades: ['9', '10', '11'], statuses: ['ACTIVE'], minAge: 14, maxAge: 18 },
      imageUrl: COVERS.blue,
    }),
    campaign({
      title: 'Censo de ocupación de egresados',
      description:
        'Cuéntanos si estudias, trabajas o ambas cosas para entender qué pasa después del colegio.',
      startsAt: dayFromNow(14),
      endsAt: dayFromNow(69, true),
      criteria: { statuses: ['ALUMNI'] },
      fieldsToUpdate: ['email', ...OCCUPATION],
    }),
    campaign({
      title: 'Orientación vocacional grado 10',
      description: 'Borrador para la jornada de orientación del primer semestre.',
      status: 'DRAFT',
      startsAt: dayFromNow(56),
      endsAt: dayFromNow(99, true),
      criteria: { grades: ['10'], statuses: ['ACTIVE'] },
      imageUrl: COVERS.green,
    }),
    campaign({
      title: 'Actualización de direcciones 2025',
      description: 'Campaña del año pasado para actualizar la dirección de residencia.',
      status: 'CLOSED',
      startsAt: dayFromNow(-476),
      endsAt: dayFromNow(-386, true),
      criteria: { statuses: ['ACTIVE'] },
      fieldsToUpdate: ['address', 'localityId', 'neighborhoodId'],
      imageUrl: COVERS.yellow,
    }),
    campaign({
      title: '¿Estudias o trabajas?',
      description: 'Queremos saber quiénes de grado 11 ya trabajan o estudian algo más.',
      startsAt: dayFromNow(-3),
      endsAt: dayFromNow(27, true),
      criteria: { grades: ['11'], statuses: ['ACTIVE'] },
      fieldsToUpdate: OCCUPATION,
    }),
    campaign({
      title: 'Barrio y localidad 2025',
      description: 'Actualización del barrio y la localidad de residencia.',
      status: 'CLOSED',
      startsAt: dayFromNow(-300),
      endsAt: dayFromNow(-240, true),
      fieldsToUpdate: ['localityId', 'neighborhoodId'],
    }),
    campaign({
      ...district,
      title: 'Censo distrital de actualización',
      description:
        'Confirma tus datos de contacto para recibir las novedades de la Secretaría de Educación.',
      startsAt: dayFromNow(-12),
      endsAt: dayFromNow(60, true),
      criteria: { statuses: ['ACTIVE'] },
      fieldsToUpdate: ['phone', 'address', 'localityId', 'neighborhoodId'],
      imageUrl: COVERS.green,
    }),
    campaign({
      ...district,
      title: 'Caracterización de egresados',
      description: 'Seguimiento a la vinculación laboral y educativa de los egresados.',
      startsAt: dayFromNow(20),
      endsAt: dayFromNow(80, true),
      scope: 'LOCALITIES',
      scopeLocalityIds: [1, 4],
      criteria: { statuses: ['ALUMNI'] },
      fieldsToUpdate: OCCUPATION,
    }),
    campaign({
      ...district,
      title: 'Teléfonos de contacto 2025',
      description: 'Piloto del año pasado en tres colegios.',
      status: 'CLOSED',
      startsAt: dayFromNow(-200),
      endsAt: dayFromNow(-120, true),
      scope: 'TENANTS',
      scopeTenantIds: tenantIds,
      criteria: { statuses: ['ACTIVE'] },
      fieldsToUpdate: ['phone'],
      imageUrl: COVERS.blue,
    }),
  ];
}

const TOPICS = [
  ['Teléfono de contacto', 'Confirma el número donde podemos llamarte.', ['phone']],
  ['Dirección de residencia', 'Revisa la dirección donde vives ahora.', ['address']],
  ['Correo electrónico', 'Confirma el correo que sí revisas.', ['email']],
  ['Barrio y localidad', 'Cuéntanos si te mudaste.', ['localityId', 'neighborhoodId']],
  ['Ocupación actual', 'Cuéntanos si estudias o trabajas.', OCCUPATION],
];

/**
 * Campañas de relleno para que el paginador tenga varias páginas. Las del
 * colegio van cerradas, porque solo puede tener 20 abiertas.
 */
function fillerCampaigns() {
  const covers = [COVERS.blue, null, COVERS.green, COVERS.yellow];
  const build = (index, overrides) => {
    const [title, description, fieldsToUpdate] = TOPICS[index % TOPICS.length];
    return campaign({
      title: `${title} ${index + 1}`,
      description,
      fieldsToUpdate,
      imageUrl: covers[index % covers.length],
      criteria: { statuses: ['ACTIVE'] },
      ...overrides,
    });
  };
  const closed = (index) => ({
    status: 'CLOSED',
    startsAt: dayFromNow(-240 - index * 10),
    endsAt: dayFromNow(-200 - index * 10, true),
  });
  const district = { origin: 'DISTRICT', scope: 'ALL', scopeLocalityIds: [], scopeTenantIds: [] };
  return [
    ...Array.from({ length: 60 }, (_, index) => build(index, closed(index))),
    // Las 21 primeras distritales están activas: son las que ve el estudiante.
    ...Array.from({ length: 62 }, (_, index) =>
      build(index, {
        ...(index < 21
          ? { startsAt: dayFromNow(-5 - index), endsAt: dayFromNow(30 + index, true) }
          : closed(index)),
        ...district,
        title: `${TOPICS[index % TOPICS.length][0]} distrital ${index + 1}`,
      }),
    ),
  ];
}

const FIRST_NAMES = [
  'Daniela', 'Santiago', 'Tomás', 'Sara', 'Luis Miguel', 'Isabella', 'Andrés', 'Sofía', 'Camilo',
  'Laura', 'Samuel', 'Mariana', 'Juan David', 'Gabriela', 'Nicolás', 'Paula', 'Sebastián',
  'Antonia', 'Emilio', 'Natalia',
]; // prettier-ignore
const LAST_NAMES = [
  'Ariza Molina', 'Barrios Peña', 'Mejía Ortega', 'Pacheco Ruiz', 'Vega Arrieta', 'Fontalvo Mora',
  'Guerra Soto', 'Herrera Cano', 'Jiménez Arias', 'Castro Díaz', 'Escorcia Ruiz', 'Ospino Lara',
  'Padilla Coll', 'Quintero Paz', 'Romero Gil', 'Salas Pinto', 'Torres Mier',
]; // prettier-ignore

/**
 * Estudiantes ficticios de más, para que haya páginas y cifras que mirar.
 *
 * @param count Cuántos crear.
 * @param seed Número que separa los documentos de cada colegio.
 */
export function buildStudents(count, seed = 0) {
  return Array.from({ length: count }, (_, index) => {
    const alumni = index % 9 === 8;
    const grade = alumni ? 11 : [11, 11, 10, 9, 11, 8][index % 6];
    const days = [0, 12, 132, 214, 41][index % 5];
    const localityId = (index % 5) + 1;
    return {
      id: randomUUID(),
      documentTypeCode: alumni ? 'CC' : 'TI',
      documentNumber: String(1_050_000_000 + seed * 1000 + index),
      firstNames: FIRST_NAMES[(index + seed) % FIRST_NAMES.length],
      lastNames: LAST_NAMES[(index * 5 + seed) % LAST_NAMES.length],
      birthDate: `${new Date().getFullYear() - grade - 5 - (alumni ? 2 : 0)}-0${(index % 9) + 1}-15`,
      genderCode: index % 2 === 0 ? 'F' : 'M',
      email: `estudiante${seed}.${index}@example.test`,
      phone: null,
      address: null,
      localityId,
      neighborhoodId: localityId * 100 + 1,
      gradeCode: String(grade),
      groupName: ['A', 'B', 'C'][index % 3],
      status: alumni ? 'ALUMNI' : 'ACTIVE',
      readyToGraduate: !alumni && grade === 11 && index % 4 !== 1,
      graduatedAt: alumni ? '2025-11-30T18:00:00.000Z' : null,
      dataUpdatedAt: new Date(Date.now() - days * DAY_MS).toISOString(),
      freshness: days < 90 ? 'GREEN' : days < 180 ? 'YELLOW' : 'RED',
      pendingActivation: index % 7 === 3,
    };
  });
}

function ageOf(birthDate) {
  const today = toDay(Date.now());
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return today.slice(5) < birthDate.slice(5) ? years - 1 : years;
}

function meetsCriteria(student, criteria) {
  const allows = (list, value) => !list?.length || list.includes(value);
  const age = ageOf(student.birthDate);
  return (
    allows(criteria.grades, student.gradeCode) &&
    allows(criteria.statuses, student.status) &&
    allows(criteria.localityIds, student.localityId) &&
    allows(criteria.neighborhoodIds, student.neighborhoodId) &&
    (criteria.minAge === undefined || age >= criteria.minAge) &&
    (criteria.maxAge === undefined || age <= criteria.maxAge) &&
    (criteria.readyToGraduate === undefined || student.readyToGraduate === criteria.readyToGraduate)
  );
}

/** Error con la misma forma que manda la API; lo captura el manejador. */
class MockError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}
const invalid = (field, message) =>
  new MockError(400, 'VALIDATION_FAILED', 'Hay datos inválidos en la campaña.', [
    { field, message },
  ]);
const notFound = () => new MockError(404, 'NOT_FOUND', 'No encontramos esa campaña.');

/** Saca el archivo del campo `image` de un cuerpo multipart. */
function readImage(buffer, contentType = '') {
  const boundary = /boundary=(?:"([^"]+)"|([^;]+))/.exec(contentType);
  const mark = `--${boundary?.[1] ?? boundary?.[2]}`;
  const start = buffer.indexOf('name="image"');
  const headerEnd = buffer.indexOf('\r\n\r\n', start);
  const end = buffer.indexOf(`\r\n${mark}`, headerEnd);
  if (!boundary || start < 0 || headerEnd < 0 || end < 0) {
    throw invalid('image', 'Envía la imagen en el campo "image".');
  }
  const type = /content-type:\s*(\S+)/i.exec(buffer.subarray(start, headerEnd).toString())?.[1];
  const data = buffer.subarray(headerEnd + 4, end);
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) {
    throw new MockError(400, 'FILE_TYPE_NOT_ALLOWED', 'La imagen debe ser JPG, PNG o WebP.');
  }
  if (data.length > MAX_IMAGE_BYTES) {
    throw new MockError(413, 'FILE_TOO_LARGE', 'La imagen no puede pesar más de 2 MB.');
  }
  return `data:${type};base64,${data.toString('base64')}`;
}

/**
 * Crea el manejador de campañas del mock.
 *
 * @param {object} deps Datos y utilidades de `mock-api.mjs`.
 * @returns {Function} `(req, res, url, user) => Promise<boolean>`; `true` si ya respondió.
 */
export function createCampaignsMock({
  students,
  tenants,
  schoolId,
  sendJson,
  sendError,
  requireRole,
  paginate,
  readBody,
  readJsonBody,
}) {
  const campaigns = [...sampleCampaigns(tenants.map((tenant) => tenant.id)), ...fillerCampaigns()];
  // `campaña:estudiante` → { status, enrolledAt, updatedAt }
  const enrollments = new Map();
  const lastReminders = new Map();
  const schools = [
    { ...tenants.find((tenant) => tenant.id === schoolId), students },
    ...tenants
      .filter((tenant) => tenant.id !== schoolId)
      .map((tenant, index) => ({ ...tenant, students: buildStudents(18, index + 1) })),
  ];

  const keyOf = (item, student) => `${item.id}:${student.id}`;
  const enrollmentOf = (item, student) => enrollments.get(keyOf(item, student)) ?? null;

  function setEnrollment(item, student, status, at = new Date().toISOString()) {
    const before = enrollmentOf(item, student);
    enrollments.set(keyOf(item, student), {
      status,
      enrolledAt: before?.enrolledAt ?? at,
      updatedAt: at,
    });
  }

  function statusOf(item) {
    return item.endsAt && new Date(item.endsAt) < new Date() ? 'CLOSED' : item.status;
  }
  const detail = (item) => ({ ...item, status: statusOf(item) });

  /** Elegibles de una campaña con el nombre de su colegio. */
  function eligibleOf(item) {
    const reached = schools.filter((school) => {
      if (item.origin === 'INSTITUTIONAL') return school.id === schoolId;
      if (item.scope === 'LOCALITIES') return item.scopeLocalityIds.includes(school.locality.id);
      if (item.scope === 'TENANTS') return item.scopeTenantIds.includes(school.id);
      return true;
    });
    return reached.flatMap((school) =>
      school.students
        .filter((student) => meetsCriteria(student, item.criteria))
        .sort((a, b) => a.lastNames.localeCompare(b.lastNames, 'es'))
        .map((student) => ({ student, schoolName: school.name })),
    );
  }

  // Avance de ejemplo: de cada nueve, cinco actualizaron, dos solo se inscribieron y dos nada.
  for (const item of campaigns) {
    if (new Date(item.startsAt) > new Date()) continue;
    eligibleOf(item).forEach(({ student }, index) => {
      if (student === students[0]) return;
      const at = new Date(Date.now() - (index % 6) * DAY_MS).toISOString();
      if (index % 9 < 5) setEnrollment(item, student, 'UPDATED', at);
      else if (index % 9 < 7) setEnrollment(item, student, 'ENROLLED', at);
    });
  }
  // Valentina (la cuenta de estudiante) ve una campaña en cada estado.
  const byTitle = (title) => campaigns.find((item) => item.title === title);
  setEnrollment(byTitle('Graduados'), students[0], 'ENROLLED');
  setEnrollment(byTitle('Censo distrital de actualización'), students[0], 'UPDATED');

  const countOpen = () =>
    campaigns.filter(
      (item) =>
        item.origin === 'INSTITUTIONAL' && !item.isSystemCampaign && statusOf(item) !== 'CLOSED',
    ).length;

  function assertCapacity() {
    if (countOpen() < MAX_OPEN) return;
    throw new MockError(
      409,
      'CAMPAIGN_LIMIT_REACHED',
      'El colegio ya tiene 20 campañas abiertas (borradores, programadas o activas). Espera a que alguna cierre para crear o reabrir otra.',
    );
  }

  function checkScope(item) {
    if (item.scope === 'LOCALITIES' && !item.scopeLocalityIds?.length) {
      throw invalid('scopeLocalityIds', 'Elige al menos una localidad.');
    }
    if (item.scope === 'TENANTS' && !item.scopeTenantIds?.length) {
      throw invalid('scopeTenantIds', 'Elige al menos un colegio.');
    }
  }

  function createCampaign(origin, body) {
    if (new Date(body.startsAt) < new Date()) {
      throw invalid('startsAt', 'El inicio no puede quedar en el pasado.');
    }
    if (new Date(body.endsAt) <= new Date(body.startsAt)) {
      throw invalid('endsAt', 'El cierre debe ser posterior al inicio.');
    }
    const scope =
      origin === 'DISTRICT'
        ? { scope: 'ALL', scopeLocalityIds: [], scopeTenantIds: [], ...body }
        : body;
    checkScope(scope);
    if (origin === 'INSTITUTIONAL') assertCapacity();
    const created = campaign({ ...scope, id: randomUUID(), origin, criteria: body.criteria ?? {} });
    campaigns.unshift(created);
    return created;
  }

  function patchCampaign(item, body) {
    if (item.isSystemCampaign) {
      const allowed = ['title', 'description', 'emailMessage'];
      if (Object.keys(body).some((key) => !allowed.includes(key))) {
        throw new MockError(
          409,
          'SYSTEM_CAMPAIGN_LOCKED',
          'En Graduados solo puedes editar el título, la descripción y el mensaje de correo.',
        );
      }
      return Object.assign(item, body);
    }
    const changesEnd = body.endsAt !== undefined && body.endsAt !== item.endsAt;
    const locked = new Date(item.startsAt) <= new Date() || changesEnd;
    const lockedKeys = ['startsAt', 'criteria', 'scope', 'scopeLocalityIds', 'scopeTenantIds'];
    const changesLocked = lockedKeys.some(
      (key) => body[key] !== undefined && JSON.stringify(body[key]) !== JSON.stringify(item[key]),
    );
    if (locked && changesLocked)
      throw new MockError(409, 'CAMPAIGN_ALREADY_STARTED', STARTED_MESSAGE);
    if (changesEnd && toDay(body.endsAt) <= toDay(Date.now())) {
      throw invalid('endsAt', 'El nuevo cierre debe ser posterior a hoy en Bogotá.');
    }
    if (new Date(body.endsAt ?? item.endsAt) <= new Date(body.startsAt ?? item.startsAt)) {
      throw invalid('endsAt', 'El cierre debe ser posterior al inicio.');
    }
    checkScope({ ...item, ...body });
    const reopens = statusOf(item) === 'CLOSED' && changesEnd;
    if (reopens && item.origin === 'INSTITUTIONAL') assertCapacity();
    return Object.assign(item, body, reopens ? { status: 'ACTIVE' } : {});
  }

  /** Estado que ve la persona: UPCOMING es una activa que todavía no empieza. */
  function visibleStatusOf(item) {
    const status = statusOf(item);
    return status === 'ACTIVE' && new Date(item.startsAt) > new Date() ? 'UPCOMING' : status;
  }

  /**
   * Página de campañas con el contrato que se le pidió al back
   * (`docs/context/DEBT.md`): filtro `status`, `openCount` y Graduados aparte.
   */
  function campaignPage(own, url) {
    const search = (url.searchParams.get('search') ?? '').trim().toLowerCase();
    const status = url.searchParams.get('status');
    if (status && !['DRAFT', 'UPCOMING', 'ACTIVE', 'CLOSED'].includes(status)) {
      throw invalid('status', 'El estado no es válido.');
    }
    const filtered = own.filter(
      (item) =>
        !item.isSystemCampaign &&
        item.title.toLowerCase().includes(search) &&
        (!status || visibleStatusOf(item) === status),
    );
    const system = own.find((item) => item.isSystemCampaign);
    return {
      ...paginate(filtered.map(detail), url),
      ...(system ? { openCount: countOpen(), systemCampaign: detail(system) } : {}),
    };
  }

  function followUpRows(item, params) {
    const rows = eligibleOf(item).map(({ student, schoolName }) => {
      const enrollment = enrollmentOf(item, student);
      return {
        studentId: student.id,
        firstNames: student.firstNames,
        lastNames: student.lastNames,
        gradeCode: student.gradeCode,
        groupName: student.groupName,
        schoolName: item.origin === 'DISTRICT' ? schoolName : null,
        enrollmentStatus: enrollment?.status ?? null,
        enrolledAt: enrollment?.enrolledAt ?? null,
        enrollmentUpdatedAt: enrollment?.updatedAt ?? null,
      };
    });
    const state = params.get('state');
    const search = (params.get('search') ?? '').toLowerCase();
    const matches = {
      missing: (row) => row.enrollmentStatus !== 'UPDATED',
      enrolled: (row) => row.enrollmentStatus === 'ENROLLED',
      updated: (row) => row.enrollmentStatus === 'UPDATED',
    };
    const filtered = rows.filter(
      (row) =>
        (!state || matches[state]?.(row)) &&
        `${row.firstNames} ${row.lastNames}`.toLowerCase().includes(search),
    );
    return { rows, filtered };
  }

  function followUp(item, url) {
    const { rows, filtered } = followUpRows(item, url.searchParams);
    const count = (status) => rows.filter((row) => row.enrollmentStatus === status).length;
    const updated = count('UPDATED');
    return {
      eligible: rows.length,
      enrolled: count('ENROLLED'),
      updated,
      missing: rows.length - updated,
      percentUpdated: rows.length ? Math.round((updated / rows.length) * 1000) / 10 : 0,
      students: paginate(filtered, url),
    };
  }

  function sendCsv(res, item, url) {
    const cell = (value) => {
      const text = String(value ?? '');
      // Igual que la API: una celda que empieza así la podría ejecutar Excel.
      const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
      return `"${safe.replaceAll('"', '""')}"`;
    };
    const lines = followUpRows(item, url.searchParams).filtered.map((row) =>
      [row.lastNames, row.firstNames, row.gradeCode, row.schoolName, row.enrollmentStatus]
        .map(cell)
        .join(','),
    );
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="seguimiento.csv"',
    });
    res.end(`\uFEFF${['apellidos,nombres,grado,colegio,estado', ...lines].join('\r\n')}`);
  }

  function remind(item) {
    const last = lastReminders.get(item.id);
    if (last && Date.now() - last < DAY_MS) {
      throw new MockError(
        409,
        'REMINDER_TOO_SOON',
        'Espera 24 horas antes de volver a enviar un recordatorio.',
        { nextAllowedAt: new Date(last + DAY_MS).toISOString() },
      );
    }
    lastReminders.set(item.id, Date.now());
    const missing = eligibleOf(item).filter(
      ({ student }) => enrollmentOf(item, student)?.status !== 'UPDATED',
    );
    const skipped = missing.filter(({ student }) => student.pendingActivation).length;
    const notified = missing.length - skipped;
    return { notified, emailsQueued: notified, skippedPendingActivation: skipped };
  }

  /** Campañas abiertas que el estudiante puede ver. */
  function visibleTo(student) {
    return campaigns.filter(
      (item) =>
        statusOf(item) === 'ACTIVE' &&
        new Date(item.startsAt) <= new Date() &&
        eligibleOf(item).some((row) => row.student === student),
    );
  }

  function myCard(item, student) {
    const { origin, id, title, description, startsAt, endsAt, isSystemCampaign } = item;
    return {
      ...{ origin, id, title, description, startsAt, endsAt, isSystemCampaign },
      fieldsToUpdate: item.fieldsToUpdate,
      imageUrl: item.imageUrl,
      enrollmentStatus: enrollmentOf(item, student)?.status ?? null,
    };
  }

  function updateMyData(item, student, body) {
    const extra = Object.keys(body).find((field) => !item.fieldsToUpdate.includes(field));
    if (extra) throw invalid(extra, 'Esta campaña no pide actualizar este dato.');
    if (body.occupationSince && body.occupationSince > toDay(Date.now())) {
      throw invalid('occupationSince', 'La fecha no puede ser futura.');
    }
    // La ocupación no se guarda en el estudiante: GET /me/student no la entrega.
    const data = Object.fromEntries(
      Object.entries(body).filter(([field]) => !OCCUPATION.includes(field)),
    );
    Object.assign(student, data, { dataUpdatedAt: new Date().toISOString(), freshness: 'GREEN' });
    setEnrollment(item, student, 'UPDATED');
  }

  function graduate(ids) {
    const skipped = [];
    for (const studentId of ids) {
      const student = students.find((candidate) => candidate.id === studentId);
      const reason = !student
        ? 'NOT_FOUND'
        : student.status === 'ALUMNI'
          ? 'ALREADY_ALUMNI'
          : student.status !== 'ACTIVE'
            ? 'INACTIVE'
            : student.gradeCode !== '11'
              ? 'NOT_GRADE_11'
              : !student.readyToGraduate
                ? 'NOT_READY_TO_GRADUATE'
                : null;
      if (reason) skipped.push({ studentId, reason });
      else {
        const graduatedAt = new Date().toISOString();
        Object.assign(student, { status: 'ALUMNI', readyToGraduate: false, graduatedAt });
      }
    }
    return { graduated: ids.length - skipped.length, skipped };
  }

  async function route(req, res, url, user) {
    const method = req.method;
    const { pathname } = url;

    if (method === 'POST' && pathname === '/students/graduate') {
      if (!requireRole(res, user, ['INSTITUTION_ADMIN'])) return true;
      const { studentIds = [] } = await readJsonBody(req);
      sendJson(res, 200, graduate(studentIds));
      return true;
    }

    const mine = /^\/me\/campaigns(?:\/(INSTITUTIONAL|DISTRICT)\/([^/]+)\/(enroll|data))?$/.exec(
      pathname,
    );
    if (mine) {
      if (!requireRole(res, user, ['STUDENT'])) return true;
      if (user.mustConsent) {
        throw new MockError(403, 'CONSENT_REQUIRED', 'Debes aceptar la política de datos vigente.');
      }
      const student = students.find((candidate) => candidate.id === user.studentId);
      const visible = visibleTo(student);
      if (!mine[1]) {
        const cards = visible.map((item) => myCard(item, student));
        sendJson(res, 200, paginate(cards, url));
        return true;
      }
      const item = visible.find(({ origin, id }) => origin === mine[1] && id === mine[2]);
      if (!item) throw notFound();
      if (mine[3] === 'data') updateMyData(item, student, await readJsonBody(req));
      else if (!enrollmentOf(item, student)) setEnrollment(item, student, 'ENROLLED');
      sendJson(res, 200, myCard(item, student));
      return true;
    }

    const tracking =
      /^\/campaigns\/(INSTITUTIONAL|DISTRICT)\/([^/]+)\/(follow-up|follow-up\.csv|remind)$/.exec(
        pathname,
      );
    if (tracking) {
      const [, origin, id, action] = tracking;
      const role = origin === 'DISTRICT' ? 'SUPER_ADMIN' : 'INSTITUTION_ADMIN';
      if (!requireRole(res, user, [role])) return true;
      const item = campaigns.find((other) => other.origin === origin && other.id === id);
      if (!item) throw notFound();
      if (action === 'remind') sendJson(res, 200, remind(item));
      else if (action === 'follow-up') sendJson(res, 200, followUp(item, url));
      else sendCsv(res, item, url);
      return true;
    }

    const crud = /^\/(district-campaigns|campaigns)(?:\/([^/]+)(\/image)?)?$/.exec(pathname);
    if (!crud) return false;
    const origin = crud[1] === 'campaigns' ? 'INSTITUTIONAL' : 'DISTRICT';
    if (!requireRole(res, user, [origin === 'DISTRICT' ? 'SUPER_ADMIN' : 'INSTITUTION_ADMIN'])) {
      return true;
    }
    const own = campaigns.filter((item) => item.origin === origin);
    if (!crud[2]) {
      if (method === 'GET') sendJson(res, 200, campaignPage(own, url));
      else if (method === 'POST') {
        sendJson(res, 201, detail(createCampaign(origin, await readJsonBody(req))));
      } else return false;
      return true;
    }
    const item = own.find(({ id }) => id === crud[2]);
    if (!item) throw notFound();
    if (crud[3] && method === 'PUT') {
      item.imageUrl = readImage(await readBody(req), req.headers['content-type']);
    } else if (!crud[3] && method === 'PATCH') {
      patchCampaign(item, await readJsonBody(req));
    } else if (crud[3] || method !== 'GET') return false;
    sendJson(res, 200, detail(item));
    return true;
  }

  return async function handleCampaigns(req, res, url, user) {
    try {
      return await route(req, res, url, user);
    } catch (error) {
      if (!(error instanceof MockError)) throw error;
      sendError(res, error.status, error.code, error.message, error.details);
      return true;
    }
  };
}
