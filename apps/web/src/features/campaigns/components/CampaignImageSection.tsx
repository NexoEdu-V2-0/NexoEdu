import { ImageUp, Upload } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { SectionCard } from '@/components/ui/section-card';
import { cn } from '@/lib/utils';
import { campaignImageError, IMAGE_ACCEPT, imageSizeLabel } from '../campaign-image.rules';

/** Propiedades de la sección de la portada. */
export interface CampaignImageSectionProps {
  /** Imagen elegida que aún no se sube. */
  file: File | null;
  /** Lo que se ve: la elegida o la que ya tenía la campaña. */
  previewUrl: string | null;
  onChange: (file: File | null) => void;
}

/**
 * Elegir la portada de la campaña. Se sube al guardar, porque la API necesita
 * que la campaña ya exista. "Quitar" solo descarta la recién elegida: la API no
 * tiene cómo borrar una portada guardada, solo cambiarla.
 */
export function CampaignImageSection({ file, previewUrl, onChange }: CampaignImageSectionProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function choose(chosen: File | undefined) {
    if (!chosen) return;
    const problem = campaignImageError(chosen);
    setError(problem);
    if (!problem) onChange(chosen);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    choose(event.dataTransfer.files[0]);
  }

  const openPicker = () => inputRef.current?.click();

  return (
    <SectionCard
      title="Imagen de la tarjeta"
      description="Opcional. Ayuda a que los estudiantes la reconozcan de un vistazo."
    >
      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        aria-label="Imagen de la tarjeta"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          choose(event.target.files?.[0]);
          // Se limpia para que elegir el mismo archivo otra vez vuelva a avisar.
          event.target.value = '';
        }}
      />
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          'flex flex-wrap items-center gap-3.5 rounded-xl border-[1.5px] p-4',
          previewUrl ? 'border-border-subtle' : 'border-dashed bg-bg-canvas',
          error ? 'border-danger-700' : previewUrl ? '' : 'border-baq-blue-200',
          dragging && 'bg-baq-blue-50',
        )}
      >
        {previewUrl ? (
          <img src={previewUrl} alt="" className="h-18 w-32 shrink-0 rounded-lg object-cover" />
        ) : (
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-baq-blue-100 text-baq-blue-600">
            <ImageUp className="size-6" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0 flex-[1_1_180px]">
          <p className="font-semibold wrap-anywhere">
            {file?.name ?? (previewUrl ? 'Imagen actual' : 'Arrastra una imagen o elígela')}
          </p>
          <p className="text-[13px] text-text-muted">
            {file
              ? `${imageSizeLabel(file.size)} · se guarda sin datos EXIF`
              : 'JPG, PNG o WebP · hasta 2 MB'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="lg" onClick={openPicker}>
            <Upload aria-hidden="true" />
            {previewUrl ? 'Cambiar imagen' : 'Elegir imagen'}
          </Button>
          {file ? (
            <Button
              type="button"
              variant="ghost"
              size="lg"
              onClick={() => {
                setError(null);
                onChange(null);
              }}
            >
              Quitar
            </Button>
          ) : null}
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-[13px] text-danger-700">
          {error}
        </p>
      ) : null}
      <Callout tone="warning">
        No subas fotos de estudiantes ni datos personales. La imagen la ven todos los elegibles. Sin
        imagen se usa un fondo por defecto.
      </Callout>
    </SectionCard>
  );
}
