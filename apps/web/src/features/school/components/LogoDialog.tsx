import { Check, Image, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  campaignImageError,
  IMAGE_ACCEPT,
  imageSizeLabel,
} from '@/features/campaigns/campaign-image.rules';
import { toastApiError } from '@/lib/api/errors';
import { useUploadSchoolLogo } from '../api';
import { SchoolDialog } from './SchoolDialog';

/** Diálogo para subir o cambiar el logo, con vista previa antes de guardar. */
export function LogoDialog({
  tenantId,
  schoolName,
  daneCode,
  hasLogo,
  onClose,
}: {
  tenantId: string | null;
  schoolName: string;
  daneCode?: string;
  hasLogo: boolean;
  onClose: () => void;
}) {
  const upload = useUploadSchoolLogo(tenantId);
  const inputRef = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // La vista previa es solo de la web; se libera al cambiar de imagen o al cerrar.
  useEffect(() => {
    if (!picked) return;
    return () => URL.revokeObjectURL(picked.url);
  }, [picked]);

  function choose(file: File | undefined) {
    if (!file) return;
    // Misma revisión rápida que la portada de campaña; la API vuelve a mirar el contenido.
    const problem = campaignImageError(file);
    setError(problem);
    // La URL `blob:` la crea el navegador; `encodeURI` no la cambia, pero deja claro
    // (también a CodeQL) que entra en `src` como dirección y no como HTML.
    setPicked(problem ? null : { file, url: encodeURI(URL.createObjectURL(file)) });
  }

  function save() {
    if (!picked) return;
    upload.mutate(picked.file, {
      onSuccess: () => {
        toast.success('Logo guardado');
        onClose();
      },
      onError: toastApiError,
    });
  }

  return (
    <SchoolDialog
      title={hasLogo ? 'Cambiar logo' : 'Subir logo'}
      description={schoolName}
      onClose={onClose}
    >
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

      {picked ? (
        <>
          <div className="flex items-center gap-4 rounded-xl border border-border-subtle bg-bg-canvas p-3">
            <img
              src={picked.url}
              alt="Imagen elegida"
              className="size-18 shrink-0 rounded-xl bg-bg-subtle object-contain p-2"
            />
            <div className="min-w-0">
              <p className="truncate font-semibold text-baq-blue-600">
                {picked.file.name} · {imageSizeLabel(picked.file.size)}
              </p>
              <Button
                type="button"
                variant="link"
                className="h-auto p-0"
                onClick={() => inputRef.current?.click()}
              >
                Elegir otra
              </Button>
            </div>
          </div>
          <LogoPreview url={picked.url} schoolName={schoolName} daneCode={daneCode} />
          {hasLogo ? (
            <p className="text-sm text-text-secondary">Reemplaza el logo actual.</p>
          ) : null}
        </>
      ) : (
        <div
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            choose(event.dataTransfer.files[0]);
          }}
          className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-baq-blue-200 bg-bg-canvas px-4 py-8 text-center"
        >
          <Image className="size-8 text-text-muted" aria-hidden="true" />
          <p className="font-semibold text-baq-blue-600">Arrastra el logo aquí</p>
          <p className="text-[13px] text-text-muted">
            JPG, PNG o WebP · hasta 2 MB · se ve mejor si es cuadrado
          </p>
          <Button
            type="button"
            variant="accent"
            size="lg"
            onClick={() => inputRef.current?.click()}
          >
            <Upload aria-hidden="true" />
            Elegir imagen
          </Button>
        </div>
      )}

      {error ? (
        <p role="alert" className="text-[13px] text-danger-700">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="lg" onClick={onClose}>
          Cancelar
        </Button>
        {picked ? (
          <Button
            type="button"
            variant="accent"
            size="lg"
            disabled={upload.isPending}
            onClick={save}
          >
            <Check aria-hidden="true" />
            {upload.isPending ? 'Guardando…' : 'Guardar logo'}
          </Button>
        ) : null}
      </div>
    </SchoolDialog>
  );
}

/** Cómo se verá el logo en el menú y en la lista de colegios. */
function LogoPreview({
  url,
  schoolName,
  daneCode,
}: {
  url: string;
  schoolName: string;
  daneCode?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="font-semibold text-baq-blue-600">Así se verá</p>
      <div className="flex flex-wrap gap-3 *:min-w-0 *:flex-[1_1_200px]">
        <figure className="flex flex-col gap-1.5">
          <figcaption className="text-[13px] font-semibold text-text-muted">En el menú</figcaption>
          <div className="flex flex-1 items-center gap-3 rounded-xl bg-baq-blue-600 p-3 text-white">
            <img src={url} alt="" className="size-9 shrink-0 object-contain" />
            <span className="min-w-0 leading-tight">
              <span className="block text-[13px] font-semibold">{schoolName}</span>
              <span className="text-[10px] font-semibold text-baq-green-300 uppercase">
                Institución educativa
              </span>
            </span>
          </div>
        </figure>
        <figure className="flex flex-col gap-1.5">
          <figcaption className="text-[13px] font-semibold text-text-muted">
            En la lista de instituciones
          </figcaption>
          <div className="flex flex-1 items-center gap-3 rounded-xl border border-border-subtle p-3">
            <img src={url} alt="" className="size-10 shrink-0 object-contain" />
            <span className="min-w-0 leading-tight">
              <span className="block text-sm font-semibold text-baq-blue-600">{schoolName}</span>
              {daneCode ? <span className="text-xs text-text-muted">DANE {daneCode}</span> : null}
            </span>
          </div>
        </figure>
      </div>
    </div>
  );
}
