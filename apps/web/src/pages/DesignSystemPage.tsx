import { Role, type SessionUser } from '@nexoedu/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/badge';
import { BrandStripe } from '@/components/ui/brand-stripe';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { CampaignCard } from '@/components/ui/campaign-card';
import { Card } from '@/components/ui/card';
import { DataTable, DataTablePagination, type DataTableColumn } from '@/components/ui/data-table';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { FreshnessChip } from '@/components/ui/freshness-chip';
import { InfoCard } from '@/components/ui/info-card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PasswordInput } from '@/components/ui/password-input';
import { PasswordStrength } from '@/components/ui/password-strength';
import { Skeleton } from '@/components/ui/skeleton';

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

const columns: DataTableColumn<DemoStudent>[] = [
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

// Usuario ficticio para que la vitrina pueda mostrar la navegación por rol.
const showcaseUser: SessionUser = {
  id: 'demo-superadmin',
  email: 'superadmin@nexoedu.test',
  role: Role.SUPER_ADMIN,
  tenantId: null,
  tenantName: null,
  mustConsent: false,
};

/** Contenido de relleno para las vistas del layout. */
function ShowcaseContent() {
  return (
    <div className="mx-auto flex w-full min-w-[320px] max-w-[1200px] flex-col gap-5">
      <div className="space-y-3">
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    </div>
  );
}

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
              <p className="text-xs font-semibold tracking-wide text-text-secondary uppercase">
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
        <Card className="gap-0 p-5">
          <h2 className="text-xl font-semibold text-baq-blue-600">Identidad</h2>
          <p className="mt-1 text-sm text-text-secondary">
            Paleta y tokens basados en el Manual de Identidad Visual 2024 de la Alcaldía de
            Barranquilla (referencia HTML).
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-border-subtle bg-bg-canvas p-4">
              <p className="text-xs font-semibold tracking-wide text-text-secondary uppercase">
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
              <p className="text-xs font-semibold tracking-wide text-text-secondary uppercase">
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
        </Card>

        {/*
          Sin recorte: los marcos de adentro ya recortan, y Chrome no respeta un recorte
          redondeado dentro de otro cuando hay desenfoque (la cabecera se salía por las esquinas).
        */}
        <Card className="gap-0 overflow-visible p-5">
          <h2 className="text-xl font-semibold text-baq-blue-600">Layout / navegación</h2>
          <p className="mt-1 text-sm text-text-secondary">
            El layout real de la aplicación con el usuario ficticio de la vitrina: sidebar, cabecera
            y contenido.
          </p>

          <h3 className="mt-4 text-sm font-semibold text-baq-blue-600">Escritorio</h3>
          <div className="mt-3 overflow-x-auto">
            <AppShell
              preview="desktop"
              className="min-w-190 rounded-xl border border-border-subtle"
              user={showcaseUser}
              onLogout={() => undefined}
              institutionLabel="Alcaldía de Barranquilla"
              breadcrumbs={[{ label: 'Alcaldía de Barranquilla' }, { label: 'Colegios' }]}
              actions={
                <Button variant="accent">
                  <Plus />
                  Nuevo colegio
                </Button>
              }
            >
              <ShowcaseContent />
            </AppShell>
          </div>

          <h3 className="mt-6 text-sm font-semibold text-baq-blue-600">Celular</h3>
          <p className="mt-1 text-sm text-text-secondary">
            El sidebar se abre como panel con el botón de menú.
          </p>
          <AppShell
            preview="mobile"
            className="mx-auto mt-3 w-90 max-w-full rounded-3xl border border-border-strong"
            user={showcaseUser}
            onLogout={() => undefined}
            institutionLabel="Alcaldía de Barranquilla"
            breadcrumbs={[{ label: 'Alcaldía de Barranquilla' }, { label: 'Colegios' }]}
            actions={
              <Button variant="accent" size="icon" aria-label="Nuevo colegio">
                <Plus />
              </Button>
            }
          >
            <ShowcaseContent />
          </AppShell>
        </Card>

        <Card className="gap-0 p-5">
          <h2 className="text-xl font-semibold text-baq-blue-600">Botones</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="default">Primario</Button>
            <Button variant="accent">Acento</Button>
            <Button variant="highlight">Destacado</Button>
            <Button variant="outline">Contorno</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="default" disabled>
              Deshabilitado
            </Button>
          </div>
        </Card>

        <Card className="gap-0 p-5">
          <h2 className="text-xl font-semibold text-baq-blue-600">Franja de marca</h2>
          <p className="mt-1 text-sm text-text-secondary">
            Ocupa el ancho de su contenedor. Variantes azul (por defecto) y roja; el grosor se
            ajusta con <code>thickness</code>.
          </p>
          <div className="mt-4 flex flex-col gap-3 text-sm text-text-secondary">
            <span>Azul · 6 px</span>
            <BrandStripe />
            <span>Roja · 6 px</span>
            <BrandStripe variant="red" />
            <span>Azul · 12 px</span>
            <BrandStripe thickness={12} />
          </div>
        </Card>

        <Card className="gap-0 p-5">
          <h2 className="text-xl font-semibold text-baq-blue-600">Campos de formulario</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <FormField label="Nombre" htmlFor="demo-name" hint="Como aparece en el documento.">
              <Input id="demo-name" placeholder="Ana María Pérez" />
            </FormField>
            <FormField label="Documento" htmlFor="demo-doc" error="El documento es obligatorio.">
              <Input id="demo-doc" placeholder="1045678901" aria-invalid />
            </FormField>
            <FormField label="Grado" htmlFor="demo-grade">
              <Select defaultValue="">
                <SelectTrigger id="demo-grade" className="w-full">
                  <SelectValue placeholder="Selecciona un grado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10°</SelectItem>
                  <SelectItem value="11">11°</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Localidad" htmlFor="demo-locality" error="Selecciona una localidad.">
              <Select defaultValue="">
                <SelectTrigger id="demo-locality" className="w-full" aria-invalid>
                  <SelectValue placeholder="Selecciona una localidad" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Riomar</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>
        </Card>

        <Card className="gap-0 p-5">
          <h2 className="text-xl font-semibold text-baq-blue-600">Pantallas de cuenta</h2>
          <p className="text-sm text-text-secondary">
            Campo de contraseña, indicador de seguridad y avisos (HU-14F).
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <FormField
              label="Contraseña"
              htmlFor="demo-password"
              hint="Debe tener mínimo 10 caracteres."
            >
              <PasswordInput id="demo-password" inputSize="lg" defaultValue="clave-larga-2026" />
              <PasswordStrength password="clave-larga-2026" />
            </FormField>
            <FormField label="Correo" htmlFor="demo-readonly" hint="Campo de solo lectura.">
              <Input id="demo-readonly" inputSize="lg" readOnly value="ana@colegio.edu.co" />
            </FormField>
            <Callout tone="warning">
              Por ser menor de edad, tu acudiente deberá autorizar el tratamiento de tus datos.
            </Callout>
            <Callout tone="danger" title="No fue posible activar la cuenta.">
              Revisa los campos marcados en rojo.
            </Callout>
            <Callout tone="info">Si ya activaste tu cuenta, puedes ingresar con tu correo.</Callout>
            <Callout tone="success">Tu contraseña fue creada correctamente.</Callout>
          </div>
        </Card>

        <Card className="gap-0 p-5">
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
        </Card>

        <Card className="gap-4 p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-baq-blue-600">Tabla</h2>
              <p className="text-sm text-text-secondary">Tabla base con paginación.</p>
            </div>
          </div>
          <DataTable columns={columns} rows={demoRows} rowKey={(row) => row.id} />
          <DataTablePagination page={page} totalPages={3} onPageChange={setPage} />
        </Card>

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
              status="ACTIVE"
              title="Campaña de lectura crítica"
              description="Fomento de lectura crítica en grados 6° a 11° en instituciones oficiales del Distrito."
              imageUrl="/nexoedu-isotipo-color.svg"
              imageAlt="Isotipo de NexoEdu"
              avatars={[
                { initials: 'AM', colorClassName: 'bg-baq-blue-600 text-white' },
                { initials: 'LC', colorClassName: 'bg-baq-green-600 text-white' },
              ]}
              extraCount="+42"
              onClick={() => toast('Campaña: Lectura crítica (demo)')}
            />
            <CampaignCard
              status="ACTIVE"
              isUpcoming
              title="Caracterización Egresados"
              description="Seguimiento de inserción universitaria y laboral para promociones 2023–2025."
              footerText="Inicia 15 Ene 2027"
              footerTextClassName="text-text-muted"
              onClick={() => toast('Campaña: Caracterización Egresados (demo)')}
            />
            <CampaignCard
              status="CLOSED"
              title="Actualización de datos 2025"
              description="Consolidación de datos de contacto y acudientes del cierre del año lectivo 2025."
              footerText="100% completada"
              footerTextClassName="text-baq-green-600"
              onClick={() => toast('Campaña: Actualización de datos 2025 (demo)')}
            />
            <CampaignCard
              status="DRAFT"
              title="Encuesta de transporte escolar"
              description="Borrador de campaña institucional; todavía no la ven los estudiantes."
              footerText="Sin publicar"
              onClick={() => toast('Campaña: Encuesta de transporte (demo)')}
            />
          </div>
        </section>

        <Card className="gap-0 p-5">
          <h2 className="text-xl font-semibold text-baq-blue-600">Dialog y toast</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="default" onClick={() => setDialogOpen(true)}>
              Abrir modal
            </Button>
            <Button
              variant="accent"
              onClick={() => toast.success('Cambios guardados correctamente.')}
            >
              Mostrar toast
            </Button>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Confirmar acción</DialogTitle>
                <DialogDescription>Este es un modal base del sistema de diseño.</DialogDescription>
              </DialogHeader>
              <p className="text-sm text-text-secondary">
                Puedes colocar aquí contenido o un formulario corto.
              </p>
              <DialogFooter>
                <DialogClose render={<Button variant="outline" />}>Cancelar</DialogClose>
                <Button
                  onClick={() => {
                    setDialogOpen(false);
                    toast.success('Acción confirmada.');
                  }}
                >
                  Confirmar
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </Card>

        <section className="grid gap-4 md:grid-cols-2">
          <Card className="gap-3 p-5">
            <h2 className="text-xl font-semibold text-baq-blue-600">Skeleton</h2>
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-10 w-full" />
          </Card>
          <EmptyState
            title="No hay estudiantes registrados"
            description="Cuando exista información, aparecerá en esta sección."
            action={<Button variant="default">Crear estudiante</Button>}
          />
        </section>
      </main>
    </div>
  );
}
