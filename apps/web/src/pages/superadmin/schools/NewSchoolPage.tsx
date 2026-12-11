import { zodResolver } from '@hookform/resolvers/zod';
import type { CreateTenantRequest } from '@nexoedu/shared';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { useCatalogs } from '@/features/catalogs/api';
import { neighborhoodsByLocality } from '@/features/catalogs/catalogs.rules';
import { useCreateTenant } from '@/features/tenants/api';
import { createTenantSchema } from '@/features/tenants/schema';
import { toastApiError } from '@/lib/api/errors';

/**
 * Pantalla del superadmin para registrar un colegio (`/superadmin/schools/new`).
 *
 * Valida con `createTenantSchema` antes de enviar. Al guardar, la API responde
 * 202 con el colegio en PROVISIONING y llevamos a su detalle.
 */
export function NewSchoolPage() {
  const navigate = useNavigate();
  const catalogs = useCatalogs();
  const createTenant = useCreateTenant();
  // La localidad no viaja a la API (sale del barrio); solo sirve para filtrar barrios.
  const [localityId, setLocalityId] = useState<number | null>(null);

  const {
    register,
    handleSubmit,
    resetField,
    formState: { errors, isSubmitting },
  } = useForm<CreateTenantRequest>({ resolver: zodResolver(createTenantSchema) });

  useEffect(() => {
    if (catalogs.error) toastApiError(catalogs.error);
  }, [catalogs.error]);

  const neighborhoods = neighborhoodsByLocality(catalogs.data?.neighborhoods ?? [], localityId);

  function handleLocalityChange(value: string) {
    setLocalityId(value ? Number(value) : null);
    // Si cambian de localidad, el barrio elegido antes ya no aplica.
    resetField('neighborhoodId');
  }

  async function onSubmit(values: CreateTenantRequest) {
    try {
      const tenant = await createTenant.mutateAsync(values);
      toast.success('Colegio registrado; preparando su espacio…');
      // TODO(T1.13): la página de detalle la hace José.
      navigate(`/superadmin/schools/${tenant.id}`);
    } catch (error) {
      // Aquí cae, por ejemplo, el 409 de un DANE que ya existe.
      toastApiError(error);
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl p-4">
      <Card>
        <CardHeader>
          <CardTitle>Registrar colegio</CardTitle>
          <CardDescription>
            Al guardarlo preparamos su espacio y le enviamos la invitación al administrador.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {catalogs.isPending ? (
            <div className="flex flex-col gap-4" aria-label="Cargando formulario">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : catalogs.isError ? (
            <p className="text-sm text-muted-foreground">
              No pudimos cargar las localidades y barrios. Recarga la página para intentarlo de
              nuevo.
            </p>
          ) : (
            <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
              <FormField label="Nombre del colegio" htmlFor="name" error={errors.name?.message}>
                <Input id="name" aria-invalid={!!errors.name} {...register('name')} />
              </FormField>

              <FormField
                label="Código DANE"
                htmlFor="daneCode"
                hint="12 dígitos, sin espacios."
                error={errors.daneCode?.message}
              >
                <Input
                  id="daneCode"
                  inputMode="numeric"
                  maxLength={12}
                  aria-invalid={!!errors.daneCode}
                  {...register('daneCode')}
                />
              </FormField>

              <FormField label="Localidad" htmlFor="localityId">
                <NativeSelect
                  id="localityId"
                  className="w-full"
                  value={localityId ?? ''}
                  onChange={(event) => handleLocalityChange(event.target.value)}
                >
                  <NativeSelectOption value="">Elige una localidad</NativeSelectOption>
                  {catalogs.data.localities.map((locality) => (
                    <NativeSelectOption key={locality.id} value={locality.id}>
                      {locality.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </FormField>

              <FormField
                label="Barrio"
                htmlFor="neighborhoodId"
                hint={localityId == null ? 'Primero elige la localidad.' : undefined}
                error={errors.neighborhoodId?.message}
              >
                <NativeSelect
                  id="neighborhoodId"
                  className="w-full"
                  disabled={localityId == null}
                  aria-invalid={!!errors.neighborhoodId}
                  defaultValue=""
                  {...register('neighborhoodId', { valueAsNumber: true })}
                >
                  <NativeSelectOption value="">Elige un barrio</NativeSelectOption>
                  {neighborhoods.map((neighborhood) => (
                    <NativeSelectOption key={neighborhood.id} value={neighborhood.id}>
                      {neighborhood.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </FormField>

              <FormField
                label="Correo del administrador"
                htmlFor="adminEmail"
                hint="Le llega la invitación para activar su cuenta."
                error={errors.adminEmail?.message}
              >
                <Input
                  id="adminEmail"
                  type="email"
                  autoComplete="off"
                  aria-invalid={!!errors.adminEmail}
                  {...register('adminEmail')}
                />
              </FormField>

              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Registrando…' : 'Registrar colegio'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
