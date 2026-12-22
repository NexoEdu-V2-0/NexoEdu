import {
  StudentStatus,
  type CatalogItem,
  type StudentListItem,
  type FreshnessLight,
} from '@nexoedu/shared';
import { Eye, Mail, Pencil, Plus, Search, SearchX, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, buttonVariants } from '@/components/ui/button';
import { DataTable, DataTablePagination, type DataTableColumn } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { FreshnessChip } from '@/components/ui/freshness-chip';
import { Input } from '@/components/ui/input';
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
import { StudentStatusBadge } from '@/features/students/components/StudentStatusBadge';
import {
  catalogName,
  FRESHNESS_LABELS,
  parseStudentListParams,
  STUDENT_STATUS_VIEW,
  updatedAgoLabel,
} from '@/features/students/students.rules';
import { totalPages, updateListSearch } from '@/features/tenants/tenants.rules';
import { toastApiError } from '@/lib/api/errors';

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
  const resend = useResendInvitation();
  const [searchText, setSearchText] = useState(params.search ?? '');
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);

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
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set('page', String(page));
      return next;
    });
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

  const hasFilters = Boolean(params.search || params.grade || params.status || params.freshness);
  const grades = catalogs.data?.grades;
  const rowProps = {
    grades,
    onResend: resendTo,
    resendingId: resend.isPending ? resend.variables : undefined,
    onEdit: (student: StudentListItem) => setEditingStudentId(student.id),
  };
  const newStudentLink = (
    <Link to="/admin/students/new" className={buttonVariants({ size: 'lg' })}>
      <Plus aria-hidden="true" />
      Nuevo estudiante
    </Link>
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
      <div className="flex w-full flex-col gap-4 text-[15px]">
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
        </div>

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
              description="Créalos uno por uno o súbelos con la carga masiva."
              action={newStudentLink}
            />
          )
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable
                columns={studentColumns(rowProps)}
                rows={students.data.items}
                rowKey={(student) => student.id}
                groupLabel={groupLabel}
              />
            </div>
            <StudentCardList students={students.data.items} {...rowProps} />
            <DataTablePagination
              page={students.data.page}
              totalPages={totalPages(students.data.total, students.data.pageSize)}
              pageSize={students.data.pageSize}
              total={students.data.total}
              onPageChange={changePage}
            />
          </>
        )}

        {editingStudentId ? (
          <EditFromList studentId={editingStudentId} onClose={closeEdit} />
        ) : null}
      </div>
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

/** Lo que necesitan la tabla y las tarjetas para pintar una fila. */
interface RowProps {
  grades: CatalogItem[] | undefined;
  onResend: (student: StudentListItem) => void;
  /** Estudiante cuya invitación se está enviando. */
  resendingId: string | undefined;
  onEdit: (student: StudentListItem) => void;
}

function studentColumns(props: RowProps): DataTableColumn<StudentListItem>[] {
  return [
    {
      key: 'student',
      header: 'Estudiante',
      render: (student) => <StudentName student={student} />,
    },
    {
      key: 'grade',
      header: 'Grado',
      render: (student) => (
        <span className="whitespace-nowrap">{gradeAndGroup(student, props.grades)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (student) => <StudentStatusBadge status={student.status} />,
    },
    {
      key: 'freshness',
      header: 'Vigencia de datos',
      render: (student) => <Freshness student={student} />,
    },
    {
      key: 'actions',
      header: 'Acciones',
      render: (student) => <RowActions student={student} {...props} />,
    },
  ];
}

/** La lista en el celular: una tarjeta por estudiante en vez de la tabla. */
function StudentCardList({ students, ...props }: RowProps & { students: StudentListItem[] }) {
  return (
    <ul aria-label="Estudiantes" className="flex flex-col gap-2.5 md:hidden">
      {students.map((student, index) => {
        const group = groupLabel(student);
        const previous = index > 0 ? groupLabel(students[index - 1]!) : undefined;
        return (
          <li key={student.id} className="flex flex-col gap-2.5">
            {group && group !== previous ? (
              <h3 className="font-brand text-[13px] font-bold tracking-wider text-text-secondary uppercase">
                {group}
              </h3>
            ) : null}
            <div className="flex flex-col gap-2.5 rounded-xl border border-border-subtle bg-white px-3.5 py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-[1_1_160px]">
                  <StudentName student={student} />
                </div>
                <StudentStatusBadge status={student.status} />
              </div>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span className="text-sm">Grado {gradeAndGroup(student, props.grades)}</span>
                <Freshness student={student} />
              </div>
              <RowActions student={student} {...props} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function gradeAndGroup(student: StudentListItem, grades: CatalogItem[] | undefined): string {
  const grade = catalogName(grades, student.gradeCode);
  return student.groupName ? `${grade} · ${student.groupName}` : grade;
}

function StudentName({ student }: { student: StudentListItem }) {
  return (
    <>
      <span className="block font-semibold wrap-anywhere">
        {student.lastNames}, {student.firstNames}
      </span>
      <span className="block text-sm text-text-muted">
        {student.documentTypeCode} {student.documentNumber}
      </span>
      {student.pendingActivation ? (
        <span className="mt-0.5 flex items-center gap-1 text-[13px] text-baq-yellow-800">
          <Mail className="size-3.5" aria-hidden="true" />
          Invitación pendiente
        </span>
      ) : null}
    </>
  );
}

function Freshness({ student }: { student: StudentListItem }) {
  return (
    <div className="flex flex-col items-start gap-1">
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
    </div>
  );
}
