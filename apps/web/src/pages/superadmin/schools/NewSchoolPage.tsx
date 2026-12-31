import { useNavigate } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { NewSchoolForm } from '@/features/tenants/components/NewSchoolDialog';

/**
 * Pantalla del superadmin para registrar un colegio (`/superadmin/schools/new`).
 * Comparte el formulario con {@link NewSchoolDialog}.
 */
export function NewSchoolPage() {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Registrar institución"
        back={{ to: '/superadmin/schools', label: 'Instituciones' }}
        meta="Al guardarlo preparamos su espacio y le enviamos la invitación al administrador."
      />
      <div className="flex w-full flex-col gap-5">
        <Card className="w-full max-w-2xl pt-5">
          <CardContent>
            <NewSchoolForm onCancel={() => navigate('/superadmin/schools')} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
