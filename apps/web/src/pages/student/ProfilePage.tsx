import {
  StudentStatus,
  type CatalogsResponse,
  type SessionUser,
  type StudentDetail,
} from '@nexoedu/shared';
import { UserRound } from 'lucide-react';
import { useEffect } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FreshnessChip } from '@/components/ui/freshness-chip';
import { Skeleton } from '@/components/ui/skeleton';
import { useCatalogs } from '@/features/catalogs/api';
import { useMyStudent } from '@/features/students/api';
import { DataCard } from '@/features/students/components/DataCard';
import { FreshnessCard } from '@/features/students/components/FreshnessCard';
import { OccupationCard } from '@/features/students/components/OccupationCard';
import {
  catalogName,
  daysSince,
  formatDate,
  STUDENT_STATUS_VIEW,
} from '@/features/students/students.rules';
import { ApiError } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';
import { useSession } from '@/lib/auth/session';

/**
 * Inicio del estudiante (`/student/profile`): los datos que su colegio tiene de él.
 * El egresado además reporta aquí su ocupación (HU-35F).
 */
export function ProfilePage() {
  const { user } = useSession();
  const student = useMyStudent();
  const catalogs = useCatalogs();

  const error = student.error ?? catalogs.error;
  useEffect(() => {
    if (error) toastApiError(error);
  }, [error]);

  if (student.isPending || catalogs.isPending) {
    return (
      <div className="flex flex-col gap-4" aria-label="Cargando tu perfil">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-52 w-full" />
      </div>
    );
  }

  if (student.isError || catalogs.isError) {
    const noProfile = student.error instanceof ApiError && student.error.status === 404;
    return (
      <EmptyState
        icon={<UserRound aria-hidden="true" />}
        title={noProfile ? 'Aún no tienes un perfil de estudiante' : 'No pudimos cargar tu perfil'}
        description={
          noProfile ? 'Avísale a tu institución.' : 'Revisa tu conexión e intenta de nuevo.'
        }
        action={
          noProfile ? undefined : (
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                void student.refetch();
                void catalogs.refetch();
              }}
            >
              Reintentar
            </Button>
          )
        }
      />
    );
  }

  return <ProfileView user={user} student={student.data} catalogs={catalogs.data} />;
}

function ProfileView({
  user,
  student,
  catalogs,
}: {
  user: SessionUser | null;
  student: StudentDetail;
  catalogs: CatalogsResponse;
}) {
  const firstName = student.firstNames.split(' ')[0];
  const isAlumni = student.status === StudentStatus.ALUMNI;
  const grade = catalogName(catalogs.grades, student.gradeCode);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Mi perfil"
        meta={
          <>
            <FreshnessChip status={student.freshness} />
            <span>Hola, {firstName}. Estos son los datos que tu institución tiene de ti.</span>
          </>
        }
      />

      <div className="flex w-full flex-col gap-5">
        <FreshnessCard title="Vigencia de tus datos" status={student.freshness}>
          <UpdatedText dataUpdatedAt={student.dataUpdatedAt} />
          {isAlumni
            ? null
            : ' Cuando tu institución abra una campaña podrás revisarlos y ponerlos al día.'}
        </FreshnessCard>

        {isAlumni ? <OccupationCard student={student} /> : null}

        <div className="grid items-start gap-5 lg:grid-cols-2">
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
            title="Datos académicos"
            items={[
              { label: 'Institución', value: user?.tenantName },
              { label: 'Estado', value: STUDENT_STATUS_VIEW[student.status].label },
              ...(isAlumni
                ? [
                    {
                      label: 'Último grado',
                      value: student.groupName ? `${grade} · Grupo ${student.groupName}` : grade,
                    },
                    {
                      label: 'Graduado el',
                      value: student.graduatedAt ? formatDate(student.graduatedAt) : null,
                    },
                  ]
                : [
                    { label: 'Grado', value: grade },
                    { label: 'Grupo', value: student.groupName },
                  ]),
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

        <p className="text-sm text-text-muted">
          Si ves un dato equivocado, avísale a tu institución.
        </p>
      </div>
    </div>
  );
}

function UpdatedText({ dataUpdatedAt }: { dataUpdatedAt: string | null }) {
  if (!dataUpdatedAt) return 'Tus datos nunca se han actualizado.';
  const days = daysSince(dataUpdatedAt, new Date());
  const ago = days === 0 ? null : days === 1 ? '1 día' : `${days} días`;
  return (
    <>
      Tus datos se actualizaron {ago ? 'hace ' : ''}
      <strong>{ago ?? 'hoy'}</strong> ({formatDate(dataUpdatedAt)}).
    </>
  );
}
