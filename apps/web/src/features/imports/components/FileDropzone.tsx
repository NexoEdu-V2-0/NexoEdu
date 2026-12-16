import { FileSpreadsheet, FolderOpen, Upload } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { IMPORT_ACCEPT, IMPORT_MAX_FILE_MB, IMPORT_MAX_ROWS } from '../imports.rules';

/** Propiedades de la zona de carga. */
export interface FileDropzoneProps {
  /** Archivo elegido, o `null` si aún no hay. */
  file: File | null;
  /** Texto bajo el nombre del archivo ("212 KB · formato .xlsx válido"). */
  detail?: string;
  /** Error que impide revisar el archivo (del navegador o de la API). */
  error?: string;
  /** Se llama con el archivo que la persona eligió o soltó. */
  onSelect: (file: File) => void;
}

/**
 * Zona para arrastrar o elegir el archivo de la carga. Muestra la zona punteada
 * mientras no haya un archivo bueno y, debajo, el archivo elegido con
 * "Cambiar archivo". La revisión del archivo la hace quien la usa.
 */
export function FileDropzone({ file, detail, error, onSelect }: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const showZone = !file || Boolean(error);

  function openPicker() {
    inputRef.current?.click();
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files[0];
    if (dropped) onSelect(dropped);
  }

  return (
    <div className="flex flex-col gap-4">
      {/* El input queda oculto: lo abren "Elegir archivo" y "Cambiar archivo". */}
      <input
        ref={inputRef}
        type="file"
        accept={IMPORT_ACCEPT}
        aria-label="Archivo de la carga"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          if (chosen) onSelect(chosen);
          // Se limpia para que elegir el mismo archivo otra vez vuelva a avisar.
          event.target.value = '';
        }}
      />

      {showZone ? (
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={cn(
            'flex flex-col items-center gap-2.5 rounded-xl border-2 border-dashed bg-bg-subtle px-4 py-8 text-center',
            error ? 'border-danger-700' : 'border-baq-blue-400',
            dragging && 'bg-baq-blue-50',
          )}
        >
          <span className="inline-flex size-14 items-center justify-center rounded-full bg-baq-blue-600 text-white">
            <Upload className="size-6" aria-hidden="true" />
          </span>
          <p className="text-[17px] font-bold">Arrastra aquí tu archivo</p>
          <p className="text-sm text-text-secondary">
            .xlsx o .csv · máximo {IMPORT_MAX_FILE_MB} MB y {IMPORT_MAX_ROWS} estudiantes
          </p>
          <Button size="lg" onClick={openPicker}>
            <FolderOpen aria-hidden="true" />
            Elegir archivo
          </Button>
          {error ? (
            <p role="alert" className="leading-normal font-semibold text-danger-700">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}

      {file ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border-subtle bg-bg-canvas px-4 py-3.5">
          <FileSpreadsheet className="size-6 shrink-0 text-text-secondary" aria-hidden="true" />
          <div className="min-w-0 flex-[1_1_160px]">
            <p className="font-semibold wrap-anywhere">{file.name}</p>
            {detail ? <p className="text-sm text-text-muted">{detail}</p> : null}
          </div>
          <Button variant="outline" size="lg" onClick={openPicker}>
            Cambiar archivo
          </Button>
        </div>
      ) : null}
    </div>
  );
}
