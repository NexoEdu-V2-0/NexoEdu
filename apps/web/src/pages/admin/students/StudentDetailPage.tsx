import type { CatalogsResponse, StudentDetail } from '@nexoedu/shared';
import { History, UserMinus, UserRound, UserX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FreshnessChip } from '@/components/ui/freshness-chip';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCatalogs } from '@/features/catalogs/api';
import { WithdrawDialog } from '@/features/exit-requests/components/WithdrawDialog';
import { canWithdraw } from '@/features/exit-requests/exit-requests.rules';
import { useStudent } from '@/features/students/api';
import { DataCard } from '@/features/students/components/DataCard';
import { EditAcademicDialog } from '@/features/students/components/EditAcademicDialog';
import {
  EditPersonalDialog,
  type PersonalSection,
} from '@/features/students/components/EditPersonalDialog';
import { FreshnessCard } from '@/features/students/components/FreshnessCard';
import { StudentHistory } from '@/features/students/components/StudentHistory';
import { StudentStatusBadge } from '@/features/students/components/StudentStatusBadge';
import {
  catalogName,
  daysSince,
  formatDate,
  STUDENT_STATUS_VIEW,
} from '@/features/students/students.rules';
import { useBreadcrumbEntity } from '@/layouts/AppLayout';
import { formatBogotaDate } from '@/lib/dates';
import { isMissingRecord, toastApiError } from '@/lib/api/errors';
import { useReadOnly } from '@/lib/support/use-support-mode';

const back = { to: '/admin/students', label: 'Estudiantes' };
const DATA_TAB = 'datos';
const HISTORY_TAB = 'historial';
// Valores de `?edit=`: qué diálogo está abierto.
const EDIT_ACADEMIC = '1';
const PERSONAL_SECTIONS: PersonalSection[] = ['personal', 'contact', 'residence'];

/**
 * Detalle de un estudiante (`/admin/students/:id`). Cada tarjeta se edita en su
 * diálogo, que se abre con `?edit=`: `1` es el académico, así "Editar" de la lista
 * llega directo, y los demás son `personal`, `contact` y `residence`. La pestaña
 * Historial va en `?tab=historial`, para poder compartir el enlace.
 */
export function StudentDetailPage() {
  const { id = '' } = useParams();
  const student = useStudent(id);
  const catalogs = useCatalogs();

  useBreadcrumbEntity(
    student.data ? `${student.data.firstNames} ${student.data.lastNames}` : undefined,
  );

  // Si el estudiante no existe basta con la pantalla: el toast repetiría lo mismo.
  const notFound = isMissingRecord(student.error);
  const error = notFound ? catalogs.error : (student.error ?? catalogs.error);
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
    return (
      <EmptyState
        icon={<UserX aria-hidden="true" />}
        title={notFound ? 'No encontramos ese estudiante' : 'No pudimos cargar el estudiante'}
        description={
          notFound
            ? 'Puede que el enlace esté mal o que no sea de tu institución.'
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
  const readOnly = useReadOnly();
  const withdrawn = student.withdrawnAt !== null;
  const [withdrawing, setWithdrawing] = useState(false);
  const canEdit = !readOnly && !withdrawn;
  const editing = canEdit ? searchParams.get('edit') : null;
  const tab = searchParams.get('tab') === HISTORY_TAB ? HISTORY_TAB : DATA_TAB;
  const grade = catalogName(catalogs.grades, student.gradeCode);
  const fullName = `${student.firstNames} ${student.lastNames}`;

  function setEditing(dialog: string | null) {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (dialog) next.set('edit', dialog);
        else next.delete('edit');
        return next;
      },
      { replace: true },
    );
  }

  /** Acción del botón "Editar" de una tarjeta, o nada si la ficha es solo de consulta. */
  function editor(dialog: string) {
    return canEdit ? () => setEditing(dialog) : undefined;
  }

  // Cambiar de pestaña quita también la página del historial.
  function changeTab(value: string) {
    setSearchParams(value === HISTORY_TAB ? { tab: HISTORY_TAB } : {}, { replace: true });
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={fullName}
        back={back}
        meta={
          <>
            {withdrawn ? (
              <Badge variant="gray">Retirado</Badge>
            ) : (
              <StudentStatusBadge status={student.status} />
            )}
            {/* La vigencia mide los datos de quien sigue en el colegio. */}
            {withdrawn ? null : <FreshnessChip status={student.freshness} />}
            <span>
              {student.documentTypeCode} {student.documentNumber} · Grado {grade}
              {student.groupName ? ` · Grupo ${student.groupName}` : ''}
            </span>
          </>
        }
        actions={
          // Ya no es de este colegio: su ficha queda solo para consulta.
          canEdit && canWithdraw(student) ? (
            <Button variant="outline" size="lg" onClick={() => setWithdrawing(true)}>
              <UserMinus aria-hidden="true" />
              Retirar
            </Button>
          ) : null
        }
      />

      <Tabs value={tab} onValueChange={(value) => changeTab(String(value))}>
        <TabsList aria-label="Secciones del estudiante">
          <TabsTrigger value={DATA_TAB}>
            <UserRound aria-hidden="true" />
            Datos
          </TabsTrigger>
          <TabsTrigger value={HISTORY_TAB}>
            <History aria-hidden="true" />
            Historial
          </TabsTrigger>
        </TabsList>
        <TabsContent value={DATA_TAB}>
          <div className="flex w-full flex-col gap-5">
            {withdrawn ? null : (
              <FreshnessCard title="Vigencia de los datos" status={student.freshness}>
                <UpdatedText dataUpdatedAt={student.dataUpdatedAt} />
              </FreshnessCard>
            )}

            <div className="grid items-start gap-5 lg:grid-cols-2">
              <DataCard
                title="Datos académicos"
                onEdit={editor(EDIT_ACADEMIC)}
                items={[
                  { label: 'Grado', value: grade },
                  { label: 'Grupo', value: student.groupName },
                  { label: 'Estado', value: STUDENT_STATUS_VIEW[student.status].label },
                  { label: 'Por graduarse', value: student.readyToGraduate ? 'Sí' : 'No' },
                  ...(student.withdrawnAt
                    ? [{ label: 'Retirado el', value: formatBogotaDate(student.withdrawnAt) }]
                    : []),
                  {
                    label: 'Graduado el',
                    value: student.graduatedAt ? formatDate(student.graduatedAt) : null,
                  },
                ]}
              />
              <DataCard
                title="Datos personales"
                onEdit={editor('personal')}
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
                onEdit={editor('contact')}
                items={[
                  { label: 'Correo', value: student.email, wide: true },
                  { label: 'Teléfono', value: student.phone },
                  { label: 'Dirección', value: student.address },
                ]}
              />
              <DataCard
                title="Residencia"
                onEdit={editor('residence')}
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
        </TabsContent>
        <TabsContent value={HISTORY_TAB}>
          <StudentHistory studentId={student.id} catalogs={catalogs} />
        </TabsContent>
      </Tabs>

      <EditAcademicDialog
        student={student}
        grades={catalogs.grades}
        open={editing === EDIT_ACADEMIC}
        onOpenChange={(open) => setEditing(open ? EDIT_ACADEMIC : null)}
      />
      {PERSONAL_SECTIONS.map((section) => (
        <EditPersonalDialog
          key={section}
          section={section}
          student={student}
          catalogs={catalogs}
          open={editing === section}
          onOpenChange={(open) => setEditing(open ? section : null)}
        />
      ))}
      <WithdrawDialog student={student} open={withdrawing} onOpenChange={setWithdrawing} />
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
