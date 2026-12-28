import { School, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { campaignImageError, IMAGE_ACCEPT } from '@/features/campaigns/campaign-image.rules';

/** Propiedades de {@link SchoolLogoField}. */
export interface SchoolLogoFieldProps {
  /** Imagen elegida que aún no se sube. */
  file: File | null;
  /** Logo que ya tiene el colegio. */
  currentUrl?: string | null;
  onChange: (file: File | null) => void;
}

/** Elegir el logo dentro del alta o la edición. Se sube al guardar el formulario. */
export function SchoolLogoField({ file, currentUrl, onChange }: SchoolLogoFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const chosenUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => (chosenUrl ? URL.revokeObjectURL(chosenUrl) : undefined), [chosenUrl]);
  const previewUrl = chosenUrl ?? currentUrl;

  function choose(chosen: File | undefined) {
    if (!chosen) return;
    // Los mismos formatos y peso que la portada de campaña.
    const problem = campaignImageError(chosen);
    setError(problem);
    if (!problem) onChange(chosen);
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold">
        Logo del colegio <span className="font-normal text-text-muted">(opcional)</span>
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {previewUrl ? (
          <img
            src={previewUrl}
            alt="Vista previa del logo"
            className="size-16 shrink-0 rounded-xl border border-border-subtle bg-white object-contain p-1"
          />
        ) : (
          <span className="flex size-16 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-dashed border-baq-blue-200 bg-bg-canvas text-text-muted">
            <School className="size-6" aria-hidden="true" />
          </span>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={IMAGE_ACCEPT}
          aria-label="Archivo del logo"
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => {
            choose(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <Button type="button" variant="outline" size="lg" onClick={() => inputRef.current?.click()}>
          <Upload aria-hidden="true" />
          {previewUrl ? 'Cambiar logo' : 'Elegir logo'}
        </Button>
        {file ? (
          <Button type="button" variant="ghost" size="lg" onClick={() => onChange(null)}>
            Quitar
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-[13px] text-danger-700">
          {error}
        </p>
      ) : (
        <p className="text-[13px] text-text-muted">JPG, PNG o WebP de hasta 2 MB.</p>
      )}
    </div>
  );
}
