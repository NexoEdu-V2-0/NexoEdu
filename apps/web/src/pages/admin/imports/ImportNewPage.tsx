import { CircleCheck, Download } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { downloadTemplate, useUploadImport } from '@/features/imports/api';
import { FileDropzone } from '@/features/imports/components/FileDropzone';
import { ImportReviewing } from '@/features/imports/components/ImportReviewing';
import { ImportStepCard } from '@/features/imports/components/ImportStepCard';
import { ImportStepper } from '@/features/imports/components/ImportStepper';
import {
  IMPORT_MAX_FILE_MB,
  IMPORT_MAX_ROWS,
  validateImportFile,
  type ImportFileCheck,
} from '@/features/imports/imports.rules';
import { ApiError } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';

const TEMPLATE_RULES = [
  'Usa solo la plantilla oficial: no cambies los encabezados ni su orden.',
  `Un estudiante por fila, desde la fila 2. Máximo ${IMPORT_MAX_ROWS} filas y ${IMPORT_MAX_FILE_MB} MB.`,
  'Tipo de documento, género y grado van con su código (TI, M, 11); localidad y barrio, con su nombre.',
  'Si un documento ya existe en tu colegio, la carga actualiza a ese estudiante.',
];

/** Estado que el detalle recibe al llegar desde aquí, para mostrar los pasos. */
export interface ImportWizardState {
  fromWizard: true;
}

/**
 * Pasos 1 y 2 de la carga (`/admin/imports/new`): descargar la plantilla y subir
 * el archivo. Al subirlo, la API lo revisa completo y seguimos en el detalle del
 * lote (`/admin/imports/:id`), donde están la revisión y la confirmación.
 */
export function ImportNewPage() {
  const navigate = useNavigate();
  const upload = useUploadImport();
  const [step, setStep] = useState<1 | 2>(1);
  const [file, setFile] = useState<File | null>(null);
  const [check, setCheck] = useState<ImportFileCheck | null>(null);
  // Error de la API cuando el archivo ni se pudo leer (plantilla distinta, muy grande…).
  const [serverError, setServerError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<'xlsx' | 'csv' | null>(null);

  async function handleTemplate(format: 'xlsx' | 'csv') {
    setDownloading(format);
    try {
      await downloadTemplate(format);
    } catch (error) {
      toastApiError(error);
    } finally {
      setDownloading(null);
    }
  }

  function handleSelect(selected: File) {
    setFile(selected);
    setCheck(validateImportFile(selected));
    setServerError(null);
  }

  function handleReview() {
    if (!file || !check?.ok) return;
    upload.mutate(file, {
      onSuccess: (batch) => {
        const state: ImportWizardState = { fromWizard: true };
        navigate(`/admin/imports/${batch.id}`, { state });
      },
      onError: (error) => {
        // Los 400/413 son del archivo: el mensaje va en la zona de carga, que es
        // donde la persona lo va a corregir (guía del front, punto 6).
        if (error instanceof ApiError && (error.status === 400 || error.status === 413)) {
          setServerError(error.message);
        } else {
          toastApiError(error);
        }
      },
    });
  }

  const fileError = serverError ?? (check && !check.ok ? check.message : undefined);
  const canReview = Boolean(file && check?.ok && !serverError);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Nueva carga"
        meta={<span>Sigue los pasos para agregar o actualizar estudiantes.</span>}
        back={{ to: '/admin/imports', label: 'Volver al historial' }}
      />

      <div className="mx-auto flex w-full min-w-[320px] max-w-[1200px] flex-col gap-5 text-[15px]">
        <ImportStepper current={upload.isPending ? 3 : step} />

        {upload.isPending && file ? (
          <ImportReviewing fileName={file.name} />
        ) : step === 1 ? (
          <ImportStepCard step={1} title="Descarga la plantilla">
            <p className="leading-normal text-text-secondary">
              Descarga la plantilla, llénala con los estudiantes de tu colegio y vuelve aquí para
              subirla.
            </p>
            <ul className="flex flex-col gap-2">
              {TEMPLATE_RULES.map((rule) => (
                <li key={rule} className="flex items-start gap-2.5 leading-normal">
                  <CircleCheck
                    className="mt-0.5 size-5 shrink-0 text-baq-green-600"
                    aria-hidden="true"
                  />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap gap-2.5">
                <Button
                  variant="outline"
                  size="lg"
                  disabled={downloading !== null}
                  onClick={() => handleTemplate('xlsx')}
                >
                  <Download aria-hidden="true" />
                  Plantilla Excel
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  disabled={downloading !== null}
                  onClick={() => handleTemplate('csv')}
                >
                  <Download aria-hidden="true" />
                  Plantilla CSV
                </Button>
              </div>
              <p className="text-sm text-text-muted">
                Recomendamos Excel: trae listas desplegables para los códigos.
              </p>
            </div>
            <div>
              <Button size="lg" onClick={() => setStep(2)}>
                Continuar
              </Button>
            </div>
          </ImportStepCard>
        ) : (
          <ImportStepCard step={2} title="Sube tu archivo">
            <FileDropzone
              file={file}
              detail={check?.detail}
              error={fileError}
              onSelect={handleSelect}
            />
            {canReview ? (
              <p className="leading-normal text-text-secondary">
                Al revisarlo no se guarda nada: solo comprobamos que todas las filas estén bien.
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2.5">
              <Button variant="outline" size="lg" onClick={() => setStep(1)}>
                Atrás
              </Button>
              {file ? (
                <Button size="lg" disabled={!canReview} onClick={handleReview}>
                  Revisar archivo
                </Button>
              ) : null}
            </div>
          </ImportStepCard>
        )}
      </div>
    </div>
  );
}
