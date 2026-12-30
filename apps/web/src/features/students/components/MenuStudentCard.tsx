import { StudentStatus, type FreshnessLight } from '@nexoedu/shared';
import { Link } from 'react-router';
import { useCatalogs } from '@/features/catalogs/api';
import { useMyStudent } from '@/features/students/api';
import { catalogName, FRESHNESS_LABELS, updatedAgoLabel } from '@/features/students/students.rules';
import { cn } from '@/lib/utils';

// Tonos claros del semáforo para que se vean sobre el azul del menú.
const DOT: Record<FreshnessLight, string> = {
  GREEN: 'bg-baq-green-400',
  YELLOW: 'bg-baq-yellow-400',
  RED: 'bg-status-danger',
};

/** Propiedades de la tarjeta del estudiante en el menú. */
export interface MenuStudentCardProps {
  /** Menú contraído: solo queda el punto de color. */
  collapsed?: boolean;
  /** Se llama al pulsarla (el menú del celular lo usa para cerrarse). */
  onNavigate?: () => void;
}

/**
 * Tarjeta del menú del estudiante: su grado y grupo, y qué tan al día están sus
 * datos. Lleva a "Mi perfil". Mientras cargan los datos (o si fallan) no pinta
 * nada: es un atajo, y la página de perfil ya muestra sus propios errores.
 */
export function MenuStudentCard({ collapsed = false, onNavigate }: MenuStudentCardProps) {
  const { data: student } = useMyStudent();
  const { data: catalogs } = useCatalogs();
  if (!student || !catalogs) return null;

  const grade = catalogName(catalogs.grades, student.gradeCode);
  const title =
    student.status === StudentStatus.ALUMNI
      ? 'Egresado'
      : student.groupName
        ? `${grade} · Grupo ${student.groupName}`
        : grade;
  const status = FRESHNESS_LABELS[student.freshness];
  const updated = updatedAgoLabel(student.dataUpdatedAt, new Date());
  // "Actualizado · Actualizado hoy" se lee repetido.
  const detail = updated.replace(/^Actualizado /, '').replace(/^Hace /, 'hace ');
  const dot = <span className={cn('size-2.5 shrink-0 rounded-full', DOT[student.freshness])} />;
  const boxClass =
    'rounded-xl border border-white/10 bg-baq-blue-700/80 text-white outline-none hover:bg-white/10';

  if (collapsed) {
    const label = `${title}. Tus datos: ${status}. Ver mi perfil`;
    return (
      <Link
        to="/student/profile"
        onClick={onNavigate}
        title={label}
        aria-label={label}
        className={cn(boxClass, 'mx-auto mt-3 flex size-11 items-center justify-center')}
      >
        {dot}
      </Link>
    );
  }

  return (
    <Link to="/student/profile" onClick={onNavigate} className={cn(boxClass, 'block px-3 py-2.5')}>
      <span className="block truncate font-brand text-sm font-bold">{title}</span>
      <span className="mt-1 flex items-center gap-2 text-[13px] text-baq-blue-100">
        <span aria-hidden="true" className="flex">
          {dot}
        </span>
        <span>
          {status} · {student.dataUpdatedAt ? detail : 'nunca'}
        </span>
      </span>
    </Link>
  );
}
