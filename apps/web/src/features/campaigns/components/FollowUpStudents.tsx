import {
  CampaignOrigin,
  type CampaignFollowUp,
  type CampaignFollowUpStudent,
  type CatalogItem,
} from '@nexoedu/shared';
import { Download, Users } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, DataTablePagination, type DataTableColumn } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionCard } from '@/components/ui/section-card';
import { Skeleton } from '@/components/ui/skeleton';
import { catalogName } from '@/features/students/students.rules';
import { totalPages } from '@/features/tenants/tenants.rules';
import { DownloadLockedNote } from '@/features/support/components/DownloadLockedNote';
import { toastApiError } from '@/lib/api/errors';
import { useReadOnly } from '@/lib/support/use-support-mode';
import { downloadFollowUpXlsx } from '../api';
import {
  enrollmentView,
  FOLLOW_UP_FILTERS,
  updatedOnLabel,
  type FollowUpFilters,
} from '../follow-up.rules';

/** Propiedades de la tabla de seguimiento. */
export interface FollowUpStudentsProps {
  origin: CampaignOrigin;
  campaignId: string;
  /** Página cargada, o `undefined` mientras llega. */
  students: CampaignFollowUp['students'] | undefined;
  grades: CatalogItem[] | undefined;
  filters: FollowUpFilters;
  onChange: (filters: FollowUpFilters) => void;
  /** El colegio mirando una distrital: sin columna de colegio y sin Excel. */
  schoolView?: boolean;
}

/** Estudiantes de la campaña con su estado, el filtro y la exportación a Excel. */
export function FollowUpStudents({
  origin,
  campaignId,
  students,
  grades,
  filters,
  onChange,
  schoolView = false,
}: FollowUpStudentsProps) {
  const [exporting, setExporting] = useState(false);
  const readOnly = useReadOnly();
  const district = origin === CampaignOrigin.DISTRICT && !schoolView;
  // Sin nadie en la lista (o en el filtro elegido) el Excel saldría solo con los títulos.
  // Mientras carga tampoco se sabe aún, así que también queda apagado.
  const noStudents = !students || students.items.length === 0;

  async function exportExcel() {
    setExporting(true);
    try {
      await downloadFollowUpXlsx(origin, campaignId, filters.state);
    } catch (error) {
      toastApiError(error);
    } finally {
      setExporting(false);
    }
  }

  return (
    <SectionCard
      title="Estudiantes"
      description={
        district
          ? 'Por institución. No se muestran datos de contacto.'
          : 'Sin correo, teléfono ni fecha de nacimiento: son datos de menores.'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filtrar por estado"
          className="flex w-full gap-0.5 rounded-[10px] bg-baq-blue-100 p-1 sm:w-fit"
        >
          {FOLLOW_UP_FILTERS.map(({ value, label }) => (
            <Button
              key={label}
              variant="ghost"
              className="h-8 flex-1 rounded-md px-2 text-sm text-text-secondary aria-pressed:bg-white aria-pressed:text-baq-blue-600 aria-pressed:shadow-card sm:px-3"
              aria-pressed={filters.state === value}
              onClick={() => onChange({ ...filters, state: value, page: 1 })}
            >
              {label}
            </Button>
          ))}
        </div>
        {schoolView ? null : readOnly ? (
          // La API responde 403 a este archivo en modo soporte.
          <DownloadLockedNote>
            La descarga no está disponible en modo soporte porque trae datos personales de
            estudiantes.
          </DownloadLockedNote>
        ) : (
          <Button
            variant="accent"
            size="lg"
            disabled={exporting || noStudents}
            onClick={exportExcel}
          >
            <Download aria-hidden="true" />
            {exporting ? 'Exportando…' : 'Exportar Excel'}
          </Button>
        )}
      </div>

      {!students ? (
        <div className="flex flex-col gap-2" aria-label="Cargando estudiantes">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      ) : students.items.length === 0 ? (
        <EmptyState
          icon={<Users aria-hidden="true" />}
          title={filters.state ? 'Nadie está en ese estado' : 'Nadie cumple los criterios todavía'}
          description={
            filters.state
              ? 'Elige otro filtro para ver más estudiantes.'
              : 'Cuando un estudiante cumpla los criterios de la campaña, saldrá aquí.'
          }
        />
      ) : (
        <>
          <div className="hidden md:block">
            <DataTable
              columns={followUpColumns(grades, district)}
              rows={students.items}
              rowKey={(student) => student.studentId}
            />
          </div>
          <ul aria-label="Estudiantes" className="flex flex-col gap-2.5 md:hidden">
            {students.items.map((student) => (
              <li
                key={student.studentId}
                className="flex flex-col gap-1.5 rounded-xl border border-border-subtle bg-white px-3.5 py-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <StudentName student={student} />
                  <EnrollmentBadge student={student} />
                </div>
                {district ? <span className="text-sm">{student.schoolName}</span> : null}
                <div className="flex flex-wrap justify-between gap-2 text-sm text-text-muted">
                  <span>Grado {gradeAndGroup(student, grades)}</span>
                  <span>{updatedOnLabel(student)}</span>
                </div>
              </li>
            ))}
          </ul>
          <DataTablePagination
            page={students.page}
            totalPages={totalPages(students.total, students.pageSize)}
            pageSize={students.pageSize}
            total={students.total}
            onPageChange={(page) => onChange({ ...filters, page })}
            onPageSizeChange={(pageSize) => onChange({ ...filters, page: 1, pageSize })}
          />
        </>
      )}
    </SectionCard>
  );
}

function followUpColumns(
  grades: CatalogItem[] | undefined,
  district: boolean,
): DataTableColumn<CampaignFollowUpStudent>[] {
  const school: DataTableColumn<CampaignFollowUpStudent> = {
    key: 'school',
    header: 'Institución',
    render: (student) => student.schoolName,
  };
  return [
    {
      key: 'student',
      header: 'Estudiante',
      render: (student) => <StudentName student={student} />,
    },
    {
      key: 'grade',
      header: 'Grado',
      render: (student) => (
        <span className="whitespace-nowrap">{gradeAndGroup(student, grades)}</span>
      ),
    },
    ...(district ? [school] : []),
    {
      key: 'status',
      header: 'Estado',
      render: (student) => <EnrollmentBadge student={student} />,
    },
    { key: 'updated', header: 'Última actualización', render: updatedOnLabel },
  ];
}

function StudentName({ student }: { student: CampaignFollowUpStudent }) {
  return (
    <span className="min-w-0 font-semibold wrap-anywhere">
      {student.lastNames}, {student.firstNames}
    </span>
  );
}

function EnrollmentBadge({ student }: { student: CampaignFollowUpStudent }) {
  const view = enrollmentView(student.enrollmentStatus);
  return <Badge variant={view.badge}>{view.label}</Badge>;
}

function gradeAndGroup(
  student: CampaignFollowUpStudent,
  grades: CatalogItem[] | undefined,
): string {
  const grade = catalogName(grades, student.gradeCode);
  return student.groupName ? `${grade} · ${student.groupName}` : grade;
}
