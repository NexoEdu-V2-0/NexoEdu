import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { BrandStripe } from '@/components/ui/BrandStripe';
import { Button } from '@/components/ui/Button';
import { CampaignCard } from '@/components/ui/CampaignCard';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { FreshnessChip } from '@/components/ui/FreshnessChip';
import { InfoCard } from '@/components/ui/InfoCard';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { Table, TablePagination, type TableColumn } from '@/components/ui/Table';

interface DemoStudent {
  id: string;
  name: string;
  document: string;
  grade: string;
  status: 'Activo' | 'Egresado';
}

const demoRows: DemoStudent[] = [
  { id: '1', name: 'Ana María Pérez', document: '1045678901', grade: '11', status: 'Activo' },
  { id: '2', name: 'Carlos Gómez', document: '1045678902', grade: '10', status: 'Activo' },
  { id: '3', name: 'Luisa Rodríguez', document: '1045678903', grade: '11', status: 'Egresado' },
];

const columns: TableColumn<DemoStudent>[] = [
  { key: 'name', header: 'Nombre', render: (row) => row.name },
  { key: 'document', header: 'Documento', render: (row) => row.document },
  { key: 'grade', header: 'Grado', render: (row) => row.grade },
  {
    key: 'status',
    header: 'Estado',
    render: (row) => (
      <Badge variant={row.status === 'Activo' ? 'green' : 'blue'}>{row.status}</Badge>
    ),
  },
];

/**
 * Vitrina interna del sistema de diseño.
 * Muestra tokens y componentes base para validar consistencia visual.
 * Ruta: /design-system (sin enlace en el menú).
 */
export function DesignSystemPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [page, setPage] = useState(1);

  return (
    <div className="min-h-screen bg-bg-canvas text-text-primary">
      <BrandStripe />

      <header className="border-b border-border-subtle bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-3 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="flex items-center gap-3 sm:gap-4">
            <img
              src="/nexoedu-logo-color-nobg.svg"
              alt="NexoEdu"
              className="h-10 w-auto max-w-full"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">
                Sistema de diseño
              </p>
              <h1 className="text-2xl font-bold text-baq-blue-600">NexoEdu UI</h1>
            </div>
          </div>
          <img
            src="/nexoedu-isotipo-color-nobg.svg"
            alt="Isotipo NexoEdu"
            className="h-10 w-10 rounded-xl border border-border-subtle bg-white p-1"
          />
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:gap-8 sm:py-8">
        <section className="card">
          <h2 className="text-xl font-semibold text-baq-blue-600">Identidad</h2>
          <p className="mt-1 text-sm text-text-secondary">
            Paleta y tokens basados en el Manual de Identidad Visual 2024 de la Alcaldía de
            Barranquilla (referencia HTML).
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-border-subtle bg-bg-canvas p-4">
              <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">
                Logo color (sin fondo)
              </p>
              <div className="mt-3 flex min-h-28 items-center justify-center rounded-xl border border-border-subtle bg-white p-4">
                <img
                  src="/nexoedu-logo-color-nobg.svg"
                  alt="Logo NexoEdu a color"
                  className="max-h-16 w-auto max-w-full"
                />
              </div>
            </div>
            <div className="rounded-2xl border border-baq-blue-500 bg-baq-blue-600 p-4">
              <p className="text-xs font-semibold tracking-wide text-baq-blue-100 uppercase">
                Logo negativo (sin fondo)
              </p>
              <div className="mt-3 flex min-h-28 items-center justify-center rounded-xl border border-white/10 bg-baq-blue-700/60 p-4">
                <img
                  src="/nexoedu-logo-negative-nobg.svg"
                  alt="Logo NexoEdu en negativo"
                  className="max-h-16 w-auto max-w-full"
                />
              </div>
            </div>
            <div className="rounded-2xl border border-border-subtle bg-bg-canvas p-4">
              <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">
                Isotipo color
              </p>
              <div className="mt-3 flex min-h-28 items-center justify-center rounded-xl border border-border-subtle bg-white p-4">
                <img
                  src="/nexoedu-isotipo-color-nobg.svg"
                  alt="Isotipo NexoEdu a color"
                  className="h-20 w-20"
                />
              </div>
            </div>
            <div className="rounded-2xl border border-baq-blue-500 bg-baq-blue-600 p-4">
              <p className="text-xs font-semibold tracking-wide text-baq-blue-100 uppercase">
                Isotipo negativo
              </p>
              <div className="mt-3 flex min-h-28 items-center justify-center rounded-xl border border-white/10 bg-baq-blue-700/60 p-4">
                <img
                  src="/nexoedu-isotipo-negative-nobg.svg"
                  alt="Isotipo NexoEdu en negativo"
                  className="h-20 w-20"
                />
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-border-subtle p-4">
              <div className="h-12 rounded-lg bg-baq-blue-600" />
              <p className="mt-2 text-sm font-semibold">Azul institucional</p>
              <p className="text-xs text-text-muted">#142334</p>
            </div>
            <div className="rounded-xl border border-border-subtle p-4">
              <div className="h-12 rounded-lg bg-baq-green-500" />
              <p className="mt-2 text-sm font-semibold">Verde institucional</p>
              <p className="text-xs text-text-muted">#279848</p>
            </div>
            <div className="rounded-xl border border-border-subtle p-4">
              <div className="h-12 rounded-lg bg-baq-yellow-400" />
              <p className="mt-2 text-sm font-semibold">Amarillo institucional</p>
              <p className="text-xs text-text-muted">#FFEA00</p>
            </div>
          </div>
        </section>

        <section className="card">
          <h2 className="text-xl font-semibold text-baq-blue-600">Botones</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="primary">Primario</Button>
            <Button variant="accent">Acento</Button>
            <Button variant="highlight">Destacado</Button>
            <Button variant="outline">Contorno</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="primary" disabled>
              Deshabilitado
            </Button>
          </div>
        </section>

        <section className="card">
          <h2 className="text-xl font-semibold text-baq-blue-600">Campos de formulario</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <FormField label="Nombre" htmlFor="demo-name" hint="Como aparece en el documento.">
              <Input id="demo-name" placeholder="Ana María Pérez" />
            </FormField>
            <FormField label="Documento" htmlFor="demo-doc" error="El documento es obligatorio.">
              <Input id="demo-doc" placeholder="1045678901" hasError />
            </FormField>
            <FormField label="Grado" htmlFor="demo-grade">
              <Select
                id="demo-grade"
                placeholder="Selecciona un grado"
                options={[
                  { value: '10', label: '10°' },
                  { value: '11', label: '11°' },
                ]}
              />
            </FormField>
            <FormField label="Localidad" htmlFor="demo-locality">
              <Select
                id="demo-locality"
                hasError
                placeholder="Selecciona una localidad"
                options={[{ value: '1', label: 'Riomar' }]}
              />
            </FormField>
          </div>
        </section>

        <section className="card">
          <h2 className="text-xl font-semibold text-baq-blue-600">Badges y vigencia</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            <Badge variant="blue">Azul</Badge>
            <Badge variant="green">Verde</Badge>
            <Badge variant="yellow">Amarillo</Badge>
            <Badge variant="red">Rojo</Badge>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <FreshnessChip status="GREEN" />
            <FreshnessChip status="YELLOW" />
            <FreshnessChip status="RED" />
          </div>
        </section>

        <section className="card space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-baq-blue-600">Tabla</h2>
              <p className="text-sm text-text-secondary">Tabla base con paginación.</p>
            </div>
          </div>
          <Table columns={columns} rows={demoRows} rowKey={(row) => row.id} />
          <TablePagination page={page} totalPages={3} onPageChange={setPage} />
        </section>

        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-semibold text-baq-blue-600">Cards</h2>
            <p className="mt-1 text-sm text-text-secondary">
              Componentes de card reutilizables (metadatos y campañas), con datos de ejemplo.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <InfoCard
              label="Rector / Director"
              value="José Antonio Pérez"
              iconClassName="bg-baq-blue-50 text-baq-blue-600"
              icon={
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              }
            />
            <InfoCard
              label="Código DANE"
              value="108001003492"
              iconClassName="bg-baq-green-50 text-baq-green-600"
              icon={
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <line x1="7" y1="9" x2="17" y2="9" />
                  <line x1="7" y1="13" x2="13" y2="13" />
                </svg>
              }
            />
            <InfoCard
              label="Dirección sede"
              value="Cra. 43 # 72 - 122, Barranquilla"
              iconClassName="bg-baq-yellow-100 text-baq-blue-600"
              icon={
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
              }
            />
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <CampaignCard
              status="active"
              title="Campaña de lectura crítica"
              description="Fomento de lectura crítica en grados 6° a 11° en instituciones oficiales del Distrito."
              imageUrl="https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1200&q=80"
              imageAlt="Estudiantes leyendo y estudiando en grupo"
              avatars={[
                { initials: 'AM', colorClassName: 'bg-baq-blue-600 text-white' },
                { initials: 'LC', colorClassName: 'bg-baq-green-500 text-white' },
              ]}
              extraCount="+42"
              onClick={() => toast('Campaña: Lectura crítica (demo)')}
            />
            <CampaignCard
              status="scheduled"
              title="Caracterización Egresados"
              description="Seguimiento de inserción universitaria y laboral para promociones 2023–2025."
              imageUrl="https://images.unsplash.com/photo-1523580846011-d3a5bc25702b?auto=format&fit=crop&w=1200&q=80"
              imageAlt="Jóvenes graduados celebrando"
              footerText="Inicia 15 Ene 2027"
              footerTextClassName="text-text-muted"
              onClick={() => toast('Campaña: Caracterización Egresados (demo)')}
            />
            <CampaignCard
              status="finished"
              title="Actualización de datos 2025"
              description="Consolidación de datos de contacto y acudientes del cierre del año lectivo 2025."
              imageUrl="https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=1200&q=80"
              imageAlt="Persona organizando información en computador"
              footerText="100% completada"
              footerTextClassName="text-baq-green-600"
              onClick={() => toast('Campaña: Actualización de datos 2025 (demo)')}
            />
          </div>
        </section>

        <section className="card">
          <h2 className="text-xl font-semibold text-baq-blue-600">Dialog y toast</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="primary" onClick={() => setDialogOpen(true)}>
              Abrir modal
            </Button>
            <Button
              variant="accent"
              onClick={() => toast.success('Cambios guardados correctamente.')}
            >
              Mostrar toast
            </Button>
          </div>
          <Dialog
            open={dialogOpen}
            title="Confirmar acción"
            description="Este es un modal base del sistema de diseño."
            onClose={() => setDialogOpen(false)}
          >
            <p className="text-sm text-text-secondary">
              Puedes colocar aquí contenido o un formulario corto.
            </p>
            <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setDialogOpen(false);
                  toast.success('Acción confirmada.');
                }}
              >
                Confirmar
              </Button>
            </div>
          </Dialog>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="card space-y-3">
            <h2 className="text-xl font-semibold text-baq-blue-600">Skeleton</h2>
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-10 w-full" />
          </div>
          <EmptyState
            title="No hay estudiantes registrados"
            description="Cuando exista información, aparecerá en esta sección."
            action={<Button variant="primary">Crear estudiante</Button>}
          />
        </section>
      </main>
    </div>
  );
}
