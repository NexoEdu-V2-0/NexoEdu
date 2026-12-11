import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

/** Inicio del superadmin. TODO(T1.13): reemplazar por la lista de colegios (HU-23). */
export function SchoolsPage() {
  return (
    <EmptyState
      title="Colegios"
      description="Aquí verás la lista de colegios registrados."
      action={
        <Link to="/superadmin/schools/new" className={buttonVariants()}>
          Registrar colegio
        </Link>
      }
    />
  );
}
