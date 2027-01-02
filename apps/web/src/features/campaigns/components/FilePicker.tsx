import { FileText, Upload } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { imageSizeLabel } from '../campaign-image.rules';

/** Propiedades de {@link FilePicker}. */
export interface FilePickerProps {
  /** Qué se elige, para el lector de pantalla. */
  label: string;
  /** Tipos permitidos, separados por coma. */
  accept: string;
  file: File | null;
  /** Lo que dice cuando no hay un archivo recién elegido. */
  emptyText: string;
  /** Texto del botón cuando no hay un archivo recién elegido. */
  chooseLabel: string;
  error?: string;
  onChoose: (file: File) => void;
}

/** Elegir un documento del celular o del computador. No lo sube. */
export function FilePicker({
  label,
  accept,
  file,
  emptyText,
  chooseLabel,
  error,
  onChoose,
}: FilePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col gap-1.5">
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        aria-label={label}
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          if (chosen) onChoose(chosen);
          // Se limpia para que elegir el mismo archivo otra vez vuelva a avisar.
          event.target.value = '';
        }}
      />
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border-subtle bg-bg-canvas p-4">
        <FileText className="size-6 shrink-0 text-baq-blue-600" aria-hidden="true" />
        <div className="min-w-0 flex-[1_1_160px]">
          <p className="font-semibold wrap-anywhere">{file?.name ?? emptyText}</p>
          {file ? <p className="text-[13px] text-text-muted">{imageSizeLabel(file.size)}</p> : null}
        </div>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full sm:w-auto"
          onClick={() => inputRef.current?.click()}
        >
          <Upload aria-hidden="true" />
          {file ? 'Elegir otro' : chooseLabel}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-[13px] text-danger-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
