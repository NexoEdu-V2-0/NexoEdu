import type { CatalogsResponse, StudentDetail } from '@nexoedu/shared';
import { Pencil, UserX } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FreshnessChip } from '@/components/ui/freshness-chip';
import { Skeleton } from '@/components/ui/skeleton';
import { useCatalogs } from '@/features/catalogs/api';
import { useStudent } from '@/features/students/api';
import { DataCard } from '@/features/students/components/DataCard';
import { EditAcademicDialog } from '@/features/students/components/EditAcademicDialog';
import { FreshnessCard } from '@/features/students/components/FreshnessCard';
import { StudentStatusBadge } from '@/features/students/components/StudentStatusBadge';
import {
  catalogName,
  daysSince,
  formatDate,
  STUDENT_STATUS_VIEW,
} from '@/features/students/students.rules';
import { useBreadcrumbEntity } from '@/layouts/AppLayout';
import { ApiError } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';

const back = { to: '/admin/students', label: 'Estudiantes' };

/**
 * Detalle de un estudiante (`/admin/students/:id`). El diálogo de datos
 * académicos se abre con `?edit=1`, así "Editar" de la lista llega directo.
 */
export function StudentDetailPage() {
  const { id = '' } = useParams();
  const student = useStudent(id);
  const catalogs = useCatalogs();

  useBreadcrumbEntity(
    student.data ? `${student.data.firstNames} ${student.data.lastNames}` : undefined,
  );

  const error = student.error ?? catalogs.error;
  useEffect(() => {
    if (error) toastApiError(error);
  }, [error]);

  if (student.isPending || catalogs.isPending) {
    return (
      <div className="flex flex-col gap-4" aria-label="Cargando estudiante">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-52 w-full" />
      </div>
    );
  }

  if (student.isError || catalogs.isError) {
    const notFound = student.error instanceof ApiError && student.error.status === 404;
    return (
      <EmptyState
        icon={<UserX aria-hidden="true" />}
        title={notFound ? 'No encontramos ese estudiante' : 'No pudimos cargar el estudiante'}
        description={
          notFound
            ? 'Puede que el enlace esté mal o que no sea de tu colegio.'
            : 'Revisa tu conexión e intenta de nuevo.'
        }
        action={
          <Link to={back.to} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            Volver a estudiantes
          </Link>
        }
      />
    );
  }

  return <StudentView student={student.data} catalogs={catalogs.data} />;
}

function StudentView({
  student,
  catalogs,
}: {
  student: StudentDetail;
  catalogs: CatalogsResponse;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const editing = searchParams.get('edit') === '1';
  const grade = catalogName(catalogs.grades, student.gradeCode);
  const fullName = `${student.firstNames} ${student.lastNames}`;

  function setEditing(open: boolean) {
    setSearchParams(open ? { edit: '1' } : {}, { replace: true });
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={fullName}
        back={back}
        meta={
          <>
            <StudentStatusBadge status={student.status} />
            <FreshnessChip status={student.freshness} />
            <span>
              {student.documentTypeCode} {student.documentNumber} · Grado {grade}
              {student.groupName ? ` · Grupo ${student.groupName}` : ''}
            </span>
          </>
        }
        actions={
          <Button size="lg" onClick={() => setEditing(true)}>
            <Pencil aria-hidden="true" />
            Editar datos académicos
          </Button>
        }
      />

      <div className="mx-auto flex w-full min-w-[320px] max-w-[1200px] flex-col gap-5">
        <FreshnessCard title="Vigencia de los datos" status={student.freshness}>
          <UpdatedText dataUpdatedAt={student.dataUpdatedAt} />
        </FreshnessCard>

        <div className="grid items-start gap-5 lg:grid-cols-2">
          <DataCard
            title="Datos académicos"
            items={[
              { label: 'Grado', value: grade },
              { label: 'Grupo', value: student.groupName },
              { label: 'Estado', value: STUDENT_STATUS_VIEW[student.status].label },
              { label: 'Por graduarse', value: student.readyToGraduate ? 'Sí' : 'No' },
              {
                label: 'Graduado el',
                value: student.graduatedAt ? formatDate(student.graduatedAt) : null,
              },
            ]}
          />
          <DataCard
            title="Datos personales"
            items={[
              {
                label: 'Tipo de documento',
                value: catalogName(catalogs.documentTypes, student.documentTypeCode),
              },
              { label: 'Número', value: student.documentNumber },
              { label: 'Nombres', value: student.firstNames },
              { label: 'Apellidos', value: student.lastNames },
              { label: 'Fecha de nacimiento', value: formatDate(student.birthDate) },
              { label: 'Género', value: catalogName(catalogs.genders, student.genderCode) },
            ]}
          />
          <DataCard
            title="Contacto"
            items={[
              { label: 'Correo', value: student.email, wide: true },
              { label: 'Teléfono', value: student.phone },
              { label: 'Dirección', value: student.address },
            ]}
          />
          <DataCard
            title="Residencia"
            items={[
              {
                label: 'Localidad',
                value: catalogs.localities.find((item) => item.id === student.localityId)?.name,
              },
              {
                label: 'Barrio',
                value: catalogs.neighborhoods.find((item) => item.id === student.neighborhoodId)
                  ?.name,
              },
            ]}
          />
        </div>
      </div>

      <EditAcademicDialog
        student={student}
        grades={catalogs.grades}
        open={editing}
        onOpenChange={setEditing}
      />
    </div>
  );
}

function UpdatedText({ dataUpdatedAt }: { dataUpdatedAt: string | null }) {
  if (!dataUpdatedAt) return 'Nunca se han actualizado.';
  const days = daysSince(dataUpdatedAt, new Date());
  const ago = days === 0 ? 'hoy' : days === 1 ? 'hace 1 día' : `hace ${days} días`;
  return (
    <>
      Datos actualizados <strong>{ago}</strong> ({formatDate(dataUpdatedAt)}).
    </>
  );
}
