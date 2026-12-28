import { School, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { campaignImageError, IMAGE_ACCEPT } from '@/features/campaigns/campaign-image.rules';
import { useSchoolLogo, useUploadSchoolLogo } from '@/features/school/api';
import { toastApiError } from '@/lib/api/errors';
import { HideInSupport } from '@/features/support/components/HideInSupport';
import { useViewedUser } from '@/lib/support/use-support-mode';

/**
 * Logo del colegio (`/admin/school-logo`, HU-26). Lo ven el admin y los
 * estudiantes del colegio en el menú.
 */
export function SchoolLogoPage() {
  const user = useViewedUser();
  const tenantId = user?.tenantId ?? null;
  const logo = useSchoolLogo(tenantId);
  const upload = useUploadSchoolLogo(tenantId);
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  function choose(file: File | undefined) {
    if (!file) return;
    // Misma revisión rápida que la portada de campaña; la API vuelve a mirar el contenido.
    const problem = campaignImageError(file);
    setError(problem);
    if (problem) return;
    upload.mutate(file, {
      onSuccess: () => toast.success('Logo guardado.'),
      onError: toastApiError,
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Logo del colegio"
        meta={<p>Aparece en el menú de tu colegio, para ti y para tus estudiantes.</p>}
      />
      {logo.isPending ? (
        <div aria-label="Cargando el logo">
          <Skeleton className="h-48 w-full rounded-2xl" />
        </div>
      ) : logo.isError ? (
        <EmptyState
          title="No pudimos cargar el logo"
          description="Intenta de nuevo en un momento."
          action={
            <Button variant="outline" onClick={() => void logo.refetch()}>
              Intentar de nuevo
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-4 text-[15px]">
          <div>
            <h2 className="font-brand text-xl font-semibold text-baq-blue-600">Logo actual</h2>
            <p className="mt-1 text-text-secondary">
              JPG, PNG o WebP de hasta 2 MB. Se ve mejor si es cuadrado.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {logo.data.logoUrl ? (
              <img
                src={logo.data.logoUrl}
                alt="Logo actual del colegio"
                className="size-28 shrink-0 rounded-xl border border-border-subtle bg-white object-contain p-2"
              />
            ) : (
              <span className="flex size-28 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border-[1.5px] border-dashed border-baq-blue-200 bg-bg-canvas text-text-muted">
                <School className="size-8" aria-hidden="true" />
                <span className="text-[13px]">Sin logo</span>
              </span>
            )}
            <HideInSupport>
              <input
                ref={inputRef}
                type="file"
                accept={IMAGE_ACCEPT}
                aria-label="Archivo del logo"
                className="sr-only"
                tabIndex={-1}
                onChange={(event) => {
                  choose(event.target.files?.[0]);
                  // Se limpia para que elegir el mismo archivo otra vez vuelva a avisar.
                  event.target.value = '';
                }}
              />
              <Button
                type="button"
                size="lg"
                disabled={upload.isPending}
                onClick={() => inputRef.current?.click()}
              >
                <Upload aria-hidden="true" />
                {upload.isPending ? 'Subiendo…' : logo.data.logoUrl ? 'Cambiar logo' : 'Subir logo'}
              </Button>
            </HideInSupport>
          </div>
          {error ? (
            <p role="alert" className="text-[13px] text-danger-700">
              {error}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
