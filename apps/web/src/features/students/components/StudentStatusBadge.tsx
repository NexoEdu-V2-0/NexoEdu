import type { StudentStatus } from '@nexoedu/shared';
import { Badge } from '@/components/ui/badge';
import { STUDENT_STATUS_VIEW } from '@/features/students/students.rules';

/** Estado del estudiante en el colegio: activo, egresado o inactivo. */
export function StudentStatusBadge({ status }: { status: StudentStatus }) {
  const view = STUDENT_STATUS_VIEW[status];
  return <Badge variant={view.badge}>{view.label}</Badge>;
}
