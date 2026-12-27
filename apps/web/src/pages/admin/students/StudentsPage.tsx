import {
  StudentStatus,
  type CatalogItem,
  type StudentListItem,
  type FreshnessLight,
} from '@nexoedu/shared';
import {
  CircleCheck,
  Clock,
  Eye,
  GraduationCap,
  Mail,
  Pencil,
  Plus,
  Search,
  SearchX,
  Settings,
  UserRound,
  Users,
} from 'lucide-react';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DataTable, DataTablePagination, type DataTableColumn } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { FreshnessChip } from '@/components/ui/freshness-chip';
import { InitialsAvatar } from '@/components/ui/initials-avatar';
import { Input } from '@/components/ui/input';
import {
  ListCard,
  ListCardDivider,
  ListCardGrid,
  ListCardGroupTitle,
  ListCardRow,
} from '@/components/ui/list-card';
import { ListViewToggle, type ListView } from '@/components/ui/list-view-toggle';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useCatalogs } from '@/features/catalogs/api';
import { useResendInvitation, useStudent, useStudents } from '@/features/students/api';
import { EditAcademicDialog } from '@/features/students/components/EditAcademicDialog';
import { GraduateDialog } from '@/features/students/components/GraduateDialog';
import { GraduationNotices } from '@/features/students/components/GraduationNotices';
import { StudentStatusBadge } from '@/features/students/components/StudentStatusBadge';
import {
  canSelectToGraduate,
  studentCount,
  type GraduationResult,
} from '@/features/students/graduation.rules';
import {
  catalogName,
  FRESHNESS_LABELS,
  parseStudentListParams,
  STUDENT_STATUS_VIEW,
  updatedAgoLabel,
} from '@/features/students/students.rules';
import {
  totalPages,
  updateListPage,
  updateListPageSize,
  updateListSearch,
} from '@/features/tenants/tenants.rules';
import { HideInSupport } from '@/features/support/components/HideInSupport';
import { toastApiError } from '@/lib/api/errors';
import { personInitials } from '@/lib/initials';
import { useMediaQuery } from '@/lib/use-media-query';
import { useReadOnly } from '@/lib/support/use-support-mode';

// Esperamos a que la persona deje de escribir antes de buscar.
const SEARCH_DEBOUNCE_MS = 300;

const actionClass =
  'inline-flex min-h-8 items-center gap-1.5 rounded-sm font-semibold whitespace-nowrap underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50';

// La API ordena primero los activos y después los egresados, así que basta con
// poner el título donde empieza el segundo grupo.
function groupLabel(student: StudentListItem): string | undefined {
  return student.status === StudentStatus.ALUMNI ? 'Egresados' : undefined;
}

/**
 * Lista de estudiantes del colegio (`/admin/students`): búsqueda, filtros y
 * paginación del servidor. Los filtros viven en la URL.
 */
export function StudentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const params = parseStudentListParams(searchParams);
  const students = useStudents(params);
  const catalogs = useCatalogs();
  const readOnly = useReadOnly();
  const resend = useResendInvitation();
  const [searchText, setSearchText] = useState(params.search ?? '');
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  // Guardamos los estudiantes y no solo sus ids: la selección sigue al cambiar de
  // página y el diálogo necesita los nombres.
  const [selected, setSelected] = useState<StudentListItem[]>([]);
  const [graduating, setGraduating] = useState<StudentListItem[] | null>(null);
  const [graduation, setGraduation] = useState<GraduationResult | null>(null);
  // La tabla solo cabe en pantallas anchas; en celular siempre van tarjetas.
  const [view, setView] = useState<ListView>('table');
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const showTable = isDesktop && view === 'table';

  const closeEdit = useCallback(() => setEditingStudentId(null), []);

  const urlSearch = params.search ?? '';
  useEffect(() => {
    const text = searchText.trim();
    if (text === urlSearch) return;
    const timer = setTimeout(() => {
      setSearchParams((current) => updateListSearch(current, { search: text }), { replace: true });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchText, urlSearch, setSearchParams]);

  useEffect(() => {
    if (students.error) toastApiError(students.error);
  }, [students.error]);

  function changeFilter(key: 'grade' | 'status' | 'freshness', value: string) {
    setSearchParams((current) => updateListSearch(current, { [key]: value }));
  }

  function changePage(page: number) {
    setSearchParams((current) => updateListPage(current, page));
  }

  function changePageSize(pageSize: number) {
    setSearchParams((current) => updateListPageSize(current, pageSize));
  }

  function clearFilters() {
    setSearchText('');
    setSearchParams({});
  }

  function resendTo(student: StudentListItem) {
    resend.mutate(student.id, {
      onSuccess: () =>
        toast.success(`Invitación reenviada a ${student.firstNames} ${student.lastNames}`),
      onError: toastApiError,
    });
  }

  function toggleSelected(students: StudentListItem[], checked: boolean) {
    const ids = new Set(students.map((student) => student.id));
    setSelected((current) => [
      ...current.filter((student) => !ids.has(student.id)),
      ...(checked ? students : []),
    ]);
  }

  function finishGraduation(result: GraduationResult) {
    setGraduation(result);
    setGraduating(null);
    setSelected([]);
  }

  const hasFilters = Boolean(params.search || params.grade || params.status || params.freshness);
  const grades = catalogs.data?.grades;
  const rowProps = {
    grades,
    onResend: resendTo,
    resendingId: resend.isPending ? resend.variables : undefined,
    onEdit: (student: StudentListItem) => setEditingStudentId(student.id),
    onGraduate: (student: StudentListItem) => setGraduating([student]),
    selectedIds: new Set(selected.map((student) => student.id)),
    graduatedIds: new Set(graduation?.graduated.map((student) => student.id)),
    onToggle: toggleSelected,
    readOnly,
  };
  const newStudentLink = (
    <HideInSupport>
      <Link to="/admin/students/new" className={buttonVariants({ size: 'lg' })}>
        <Plus aria-hidden="true" />
        Nuevo estudiante
      </Link>
    </HideInSupport>
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Estudiantes"
        meta={
          <span>
            Estudiantes y egresados de tu colegio. Los inactivos solo salen si los filtras.
          </span>
        }
        actions={newStudentLink}
      />
      <section className="flex w-full flex-col gap-4 rounded-2xl border border-border-subtle bg-white p-5 text-[15px]">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
          <h2 className="font-brand text-xl font-semibold text-baq-blue-600">
            Lista de estudiantes
          </h2>
          {students.data ? (
            <span className="text-sm text-text-muted">
              {countLabel(students.data.total, hasFilters)}
            </span>
          ) : null}
        </div>

        {graduation ? (
          // La key vuelve a abrir los avisos con cada resultado nuevo.
          <GraduationNotices key={graduationKey(graduation)} result={graduation} />
        ) : null}

        <div className="flex flex-wrap items-start gap-3">
          <div className="flex flex-[2_1_100%] flex-col gap-1.5 md:flex-[2_1_260px]">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-2.5 left-3 size-5 text-text-muted"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Buscar por nombre, apellido o documento"
                aria-describedby="search-hint"
                placeholder="Buscar por nombre, apellido o documento"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                className="pl-10"
              />
            </div>
            <p id="search-hint" className="text-[13px] text-text-muted">
              Escribe las tildes: «Jose» no encuentra «José».
            </p>
          </div>
          <Select
            value={params.grade ?? ''}
            onValueChange={(value) => changeFilter('grade', value ?? '')}
          >
            <SelectTrigger aria-label="Grado" className="flex-[1_1_150px]">
              <SelectValue>
                {params.grade
                  ? (grades?.find((g) => g.code === params.grade)?.name ?? 'Todos los grados')
                  : 'Todos los grados'}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Todos los grados</SelectItem>
              {grades?.map((grade) => (
                <SelectItem key={grade.code} value={grade.code}>
                  {grade.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={params.status ?? ''}
            onValueChange={(value) => changeFilter('status', value ?? '')}
          >
            <SelectTrigger aria-label="Estado" className="flex-[1_1_150px]">
              <SelectValue>
                {params.status ? STUDENT_STATUS_VIEW[params.status].label : 'Activos y egresados'}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Activos y egresados</SelectItem>
              {Object.values(StudentStatus).map((status) => (
                <SelectItem key={status} value={status}>
                  {STUDENT_STATUS_VIEW[status].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={params.freshness ?? ''}
            onValueChange={(value) => changeFilter('freshness', value ?? '')}
          >
            <SelectTrigger aria-label="Vigencia" className="flex-[1_1_150px]">
              <SelectValue>
                {params.freshness ? FRESHNESS_LABELS[params.freshness] : 'Todas las vigencias'}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Todas las vigencias</SelectItem>
              {(Object.keys(FRESHNESS_LABELS) as FreshnessLight[]).map((light) => (
                <SelectItem key={light} value={light}>
                  {FRESHNESS_LABELS[light]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {isDesktop ? (
            <div className="md:ml-auto">
              <ListViewToggle value={view} onChange={setView} />
            </div>
          ) : null}
        </div>

        {selected.length > 0 ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-baq-green-200 bg-baq-green-50 px-3.5 py-3">
            <span aria-live="polite" className="font-semibold text-baq-green-800">
              {selected.length === 1 ? '1 seleccionado' : `${selected.length} seleccionados`}
            </span>
            <Button variant="text" size="inline" onClick={() => setSelected([])}>
              Quitar selección
            </Button>
            <Button
              variant="accent"
              size="lg"
              className="sm:ml-auto"
              onClick={() => setGraduating(selected)}
            >
              <GraduationCap aria-hidden="true" />
              Graduar {studentCount(selected.length)}
            </Button>
          </div>
        ) : null}

        {students.isPending ? (
          <div className="flex flex-col gap-2" aria-label="Cargando estudiantes">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        ) : students.isError ? (
          <EmptyState
            title="No pudimos cargar los estudiantes"
            description="Revisa tu conexión e intenta de nuevo."
            action={
              <Button variant="outline" size="lg" onClick={() => students.refetch()}>
                Reintentar
              </Button>
            }
          />
        ) : students.data.items.length === 0 ? (
          hasFilters ? (
            <EmptyState
              icon={<SearchX aria-hidden="true" />}
              title="No hay estudiantes con esos filtros"
              description="Revisa las tildes del nombre (la búsqueda las distingue) o quita algún filtro."
              action={
                <Button variant="outline" size="lg" onClick={clearFilters}>
                  Limpiar filtros
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<Users aria-hidden="true" />}
              title="Aún no hay estudiantes"
              description={
                readOnly
                  ? 'El colegio todavía no ha creado ni cargado estudiantes.'
                  : 'Créalos uno por uno o súbelos con la carga masiva.'
              }
              action={newStudentLink}
            />
          )
        ) : (
          <>
            {showTable ? (
              <DataTable
                columns={studentColumns(students.data.items, rowProps)}
                rows={students.data.items}
                rowKey={(student) => student.id}
                groupLabel={groupLabel}
                minWidth={820}
              />
            ) : (
              <StudentCardList students={students.data.items} {...rowProps} />
            )}
            <DataTablePagination
              page={students.data.page}
              totalPages={totalPages(students.data.total, students.data.pageSize)}
              pageSize={students.data.pageSize}
              total={students.data.total}
              onPageChange={changePage}
              onPageSizeChange={changePageSize}
            />
          </>
        )}

        {graduating ? (
          <GraduateDialog
            students={graduating}
            onClose={() => setGraduating(null)}
            onDone={finishGraduation}
          />
        ) : null}
        {editingStudentId ? (
          <EditFromList studentId={editingStudentId} onClose={closeEdit} />
        ) : null}
      </section>
    </div>
  );
}

/**
 * Diálogo de edición abierto desde la lista. La fila no trae todos los datos, así
 * que primero pide el detalle. Si algo falla, avisa y se cierra: así al pulsar
 * "Editar" otra vez se vuelve a intentar.
 */
function EditFromList({ studentId, onClose }: { studentId: string; onClose: () => void }) {
  const student = useStudent(studentId);
  const catalogs = useCatalogs();
  const error = student.error ?? catalogs.error;

  useEffect(() => {
    if (!error) return;
    toastApiError(error);
    onClose();
  }, [error, onClose]);

  if (!student.data || !catalogs.data) return null;
  return (
    <EditAcademicDialog
      student={student.data}
      grades={catalogs.data.grades}
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    />
  );
}

/** "642 estudiantes" o, con filtros, "3 resultados". */
function countLabel(total: number, filtered: boolean): string {
  if (filtered) return total === 1 ? '1 resultado' : `${total} resultados`;
  return total === 1 ? '1 estudiante' : `${total} estudiantes`;
}

function graduationKey({ graduated, skipped }: GraduationResult): string {
  return [
    ...graduated.map(({ id }) => id),
    '|',
    ...skipped.map(({ student }) => student.id),
  ].join();
}

/** Lo que necesitan la tabla y las tarjetas para pintar una fila. */
interface RowProps {
  grades: CatalogItem[] | undefined;
  onResend: (student: StudentListItem) => void;
  /** Estudiante cuya invitación se está enviando. */
  resendingId: string | undefined;
  onEdit: (student: StudentListItem) => void;
  onGraduate: (student: StudentListItem) => void;
  selectedIds: Set<string>;
  /** Los que se acaban de graduar, para señalarlos en la lista. */
  graduatedIds: Set<string>;
  onToggle: (students: StudentListItem[], checked: boolean) => void;
  /** Modo soporte: solo queda "Ver". */
  readOnly: boolean;
}

function studentColumns(
  students: StudentListItem[],
  props: RowProps,
): DataTableColumn<StudentListItem>[] {
  const selectable = props.readOnly ? [] : students.filter(canSelectToGraduate);
  const chosen = selectable.filter((student) => props.selectedIds.has(student.id)).length;
  const selectColumn: DataTableColumn<StudentListItem> = {
    key: 'select',
    header: 'Seleccionar',
    headerContent: (
      <Checkbox
        aria-label="Seleccionar los de grado 11 de esta página"
        checked={chosen === selectable.length}
        indeterminate={chosen > 0 && chosen < selectable.length}
        onChange={(event) => props.onToggle(selectable, event.target.checked)}
      />
    ),
    render: (student) => <SelectStudent student={student} {...props} />,
  };
  return [
    // Sin nadie de grado 11 en la página, la columna solo estorbaría.
    ...(selectable.length > 0 ? [selectColumn] : []),
    {
      key: 'student',
      header: 'Estudiante',
      icon: <UserRound />,
      render: (student) => (
        <div className="flex items-start gap-3">
          <StudentAvatar student={student} size="sm" />
          <div className="min-w-0">
            <StudentName student={student} justGraduated={props.graduatedIds.has(student.id)} />
          </div>
        </div>
      ),
    },
    {
      key: 'grade',
      header: 'Grado',
      icon: <GraduationCap />,
      render: (student) => (
        <span className="whitespace-nowrap">{gradeAndGroup(student, props.grades)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Estado',
      icon: <CircleCheck />,
      render: (student) => <StudentStatusBadge status={student.status} />,
    },
    {
      key: 'freshness',
      header: 'Vigencia de datos',
      icon: <Clock />,
      render: (student) => <Freshness student={student} />,
    },
    {
      key: 'actions',
      header: 'Acciones',
      icon: <Settings />,
      render: (student) => <RowActions student={student} {...props} />,
    },
  ];
}

/** Una tarjeta por estudiante: es la lista del celular y la vista "Tarjetas" del escritorio. */
function StudentCardList({ students, ...props }: RowProps & { students: StudentListItem[] }) {
  return (
    <ListCardGrid label="Estudiantes">
      {students.map((student, index) => {
        const group = groupLabel(student);
        const previous = index > 0 ? groupLabel(students[index - 1]!) : undefined;
        return (
          <Fragment key={student.id}>
            {group && group !== previous ? <ListCardGroupTitle>{group}</ListCardGroupTitle> : null}
            <ListCard>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <SelectStudent student={student} {...props} />
                  <StudentAvatar student={student} />
                </div>
                <StudentStatusBadge status={student.status} />
              </div>
              <div className="flex flex-col items-start gap-0.5">
                <StudentName
                  student={student}
                  justGraduated={props.graduatedIds.has(student.id)}
                  nameFirst
                />
              </div>
              <ListCardDivider />
              <ListCardRow icon={<GraduationCap />}>
                Grado {gradeAndGroup(student, props.grades)}
              </ListCardRow>
              <Freshness student={student} inline />
              <RowActions student={student} {...props} />
            </ListCard>
          </Fragment>
        );
      })}
    </ListCardGrid>
  );
}

/** Avatar con las iniciales; los egresados van en verde. */
function StudentAvatar({ student, size }: { student: StudentListItem; size?: 'sm' | 'md' }) {
  return (
    <InitialsAvatar
      initials={personInitials(student.firstNames, student.lastNames)}
      size={size}
      tone={student.status === StudentStatus.ALUMNI ? 'green' : 'blue'}
    />
  );
}

function gradeAndGroup(student: StudentListItem, grades: CatalogItem[] | undefined): string {
  const grade = catalogName(grades, student.gradeCode);
  return student.groupName ? `${grade} · ${student.groupName}` : grade;
}

/** Casilla para graduar; no sale en quien no puede graduarse. */
function SelectStudent({
  student,
  selectedIds,
  onToggle,
  readOnly,
}: Pick<RowProps, 'selectedIds' | 'onToggle' | 'readOnly'> & { student: StudentListItem }) {
  if (readOnly || !canSelectToGraduate(student)) return null;
  return (
    <Checkbox
      aria-label={`Seleccionar a ${student.firstNames} ${student.lastNames}`}
      checked={selectedIds.has(student.id)}
      onChange={(event) => onToggle([student], event.target.checked)}
    />
  );
}

function StudentName({
  student,
  justGraduated,
  nameFirst = false,
}: {
  student: StudentListItem;
  justGraduated: boolean;
  /** En las tarjetas el nombre va primero ("Daniela Ariza"); en la tabla, por apellido. */
  nameFirst?: boolean;
}) {
  return (
    <>
      {nameFirst ? (
        <h3 className="font-brand text-[17px] leading-snug font-semibold wrap-anywhere text-baq-blue-600">
          {student.firstNames} {student.lastNames}
        </h3>
      ) : (
        <span className="block font-semibold wrap-anywhere">
          {student.lastNames}, {student.firstNames}
        </span>
      )}
      <span className="block text-sm text-text-muted">
        {student.documentTypeCode} {student.documentNumber}
      </span>
      {justGraduated ? <Badge variant="green">Recién graduado</Badge> : null}
      {student.pendingActivation ? (
        <span className="mt-0.5 flex items-center gap-1 text-[13px] text-baq-yellow-800">
          <Mail className="size-3.5" aria-hidden="true" />
          Invitación pendiente
        </span>
      ) : null}
    </>
  );
}

function Freshness({ student, inline = false }: { student: StudentListItem; inline?: boolean }) {
  return (
    <div
      className={
        inline
          ? 'flex flex-wrap items-center gap-x-2.5 gap-y-1.5'
          : 'flex flex-col items-start gap-1'
      }
    >
      <FreshnessChip status={student.freshness} />
      <span className="text-[13px] text-text-muted">
        {updatedAgoLabel(student.dataUpdatedAt, new Date())}
      </span>
    </div>
  );
}

function RowActions({
  student,
  onResend,
  resendingId,
  onEdit,
  onGraduate,
  selectedIds,
}: RowProps & { student: StudentListItem }) {
  const name = `${student.firstNames} ${student.lastNames}`;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Link
        to={`/admin/students/${student.id}`}
        aria-label={`Ver a ${name}`}
        className={`${actionClass} text-baq-blue-600 hover:text-baq-blue-500`}
      >
        <Eye className="size-4" aria-hidden="true" />
        Ver
      </Link>
      <HideInSupport>
        <button
          type="button"
          onClick={() => onEdit(student)}
          aria-label={`Editar a ${name}`}
          className={`${actionClass} text-baq-green-700 hover:text-baq-green-600`}
        >
          <Pencil className="size-4" aria-hidden="true" />
          Editar
        </button>
        {student.pendingActivation ? (
          <button
            type="button"
            onClick={() => onResend(student)}
            disabled={resendingId === student.id}
            aria-label={`Reenviar invitación a ${name}`}
            className={`${actionClass} text-baq-blue-600 hover:text-baq-blue-500`}
          >
            <Mail className="size-4" aria-hidden="true" />
            Reenviar invitación
          </button>
        ) : null}
        {/* Con la fila seleccionada se gradúa desde la barra, para no tener dos caminos. */}
        {canSelectToGraduate(student) && !selectedIds.has(student.id) ? (
          <button
            type="button"
            onClick={() => onGraduate(student)}
            aria-label={`Graduar a ${name}`}
            className={`${actionClass} text-baq-green-700 hover:text-baq-green-600`}
          >
            <GraduationCap className="size-4" aria-hidden="true" />
            Graduar
          </button>
        ) : null}
      </HideInSupport>
    </div>
  );
}
