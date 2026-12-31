import type { SchoolInfo } from '@nexoedu/shared';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useSchoolInfo } from '@/features/school/api';
import { ContactCard } from '@/features/school/components/SchoolDataCards';
import { SchoolMark } from '@/features/tenants/components/SchoolMark';
import { useSession } from '@/lib/auth/session';

/**
 * "Mi institución" del estudiante (`/student/school`): el colegio al que pertenece
 * y cómo contactarlo. Es de solo lectura.
 */
export function StudentSchoolPage() {
  const { user } = useSession();
  const school = useSchoolInfo(user?.tenantId ?? null);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Mi institución"
        meta={<span>La institución a la que perteneces y cómo contactarla.</span>}
      />
      {school.isPending ? (
        <div className="flex flex-col gap-5" aria-label="Cargando tu institución">
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      ) : school.isError ? (
        <EmptyState
          title="No pudimos cargar tu institución"
          description="Revisa tu conexión e intenta de nuevo."
          action={
            <Button variant="outline" size="lg" onClick={() => void school.refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : (
        <SchoolDetails school={school.data} />
      )}
    </div>
  );
}

function SchoolDetails({ school }: { school: SchoolInfo }) {
  const hasContact =
    school.principalName || school.address || school.phone || school.email || school.website;

  return (
    <>
      <Card className="flex-row flex-wrap items-center gap-5 rounded-2xl p-6">
        <SchoolMark name={school.name} logoUrl={school.logoUrl} size="lg" />
        <div className="min-w-0 flex-[1_1_180px]">
          <h2 className="font-brand text-2xl font-semibold wrap-anywhere text-baq-blue-600">
            {school.name}
          </h2>
          <p className="text-text-secondary">Barrio {school.neighborhood.name}</p>
        </div>
      </Card>
      {hasContact ? (
        <ContactCard school={school} hideMissing />
      ) : (
        <Callout tone="info">Tu institución aún no ha registrado sus datos de contacto.</Callout>
      )}
    </>
  );
}
