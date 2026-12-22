import { zodResolver } from '@hookform/resolvers/zod';
import { ErrorCode, type CatalogsResponse, type CreateStudentRequest } from '@nexoedu/shared';
import { useEffect } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, buttonVariants } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { CheckboxField } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useCatalogs } from '@/features/catalogs/api';
import { neighborhoodsByLocality } from '@/features/catalogs/catalogs.rules';
import { useCreateStudent } from '@/features/students/api';
import { FormSection } from '@/features/students/components/FormSection';
import { createStudentSchema } from '@/features/students/schema';
import { fieldErrorsFrom, GRADUATION_GRADE } from '@/features/students/students.rules';
import { ApiError } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';

const DUPLICATE_DOCUMENT_MESSAGE = 'Ya hay un estudiante con este documento en NexoEdu.';

/** Alta individual de un estudiante (`/admin/students/new`). */
export function StudentNewPage() {
  const catalogs = useCatalogs();

  useEffect(() => {
    if (catalogs.error) toastApiError(catalogs.error);
  }, [catalogs.error]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Nuevo estudiante"
        back={{ to: '/admin/students', label: 'Estudiantes' }}
        meta={
          <span>
            Al guardar le enviamos la invitación por correo para que active su cuenta. Los campos
            con <span className="text-destructive">*</span> son obligatorios.
          </span>
        }
      />
      <div className="flex w-full flex-col gap-5">
        {catalogs.isPending ? (
          <div className="flex flex-col gap-4" aria-label="Cargando formulario">
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-44 w-full" />
          </div>
        ) : catalogs.isError ? (
          <EmptyState
            title="No pudimos cargar el formulario"
            description="Revisa tu conexión e intenta de nuevo."
            action={
              <Button variant="outline" size="lg" onClick={() => catalogs.refetch()}>
                Reintentar
              </Button>
            }
          />
        ) : (
          <StudentForm catalogs={catalogs.data} />
        )}
      </div>
    </div>
  );
}

/** El formulario, que solo se monta cuando los catálogos ya llegaron. */
function StudentForm({ catalogs }: { catalogs: CatalogsResponse }) {
  const navigate = useNavigate();
  const createStudent = useCreateStudent();
  const {
    register,
    handleSubmit,
    control,
    resetField,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateStudentRequest>({
    resolver: zodResolver(createStudentSchema),
    defaultValues: { phone: '', address: '', groupName: '', readyToGraduate: false },
  });

  const localityId = useWatch({ control, name: 'localityId' });
  const gradeCode = useWatch({ control, name: 'gradeCode' });
  const neighborhoods = neighborhoodsByLocality(catalogs.neighborhoods, localityId || null);

  async function onSubmit(values: CreateStudentRequest) {
    try {
      const student = await createStudent.mutateAsync(values);
      toast.success('Estudiante creado', {
        description: `Se envió la invitación a ${student.email}`,
      });
      navigate(`/admin/students/${student.id}`);
    } catch (error) {
      showErrors(error);
    }
  }

  /** Pone cada error de la API junto a su campo; lo que no tenga campo sale en un toast. */
  function showErrors(error: unknown) {
    const fields = error instanceof ApiError ? fieldErrorsFrom(error.details) : [];
    if (!(error instanceof ApiError) || fields.length === 0) {
      toastApiError(error);
      return;
    }
    for (const { field, message } of fields) {
      const text =
        error.code === ErrorCode.STUDENT_DOCUMENT_TAKEN ? DUPLICATE_DOCUMENT_MESSAGE : message;
      setError(field as keyof CreateStudentRequest, { message: text });
    }
  }

  const hasErrors = Object.keys(errors).length > 0;

  return (
    <form className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)} noValidate>
      {hasErrors ? (
        <Callout tone="danger" title="No se pudo guardar.">
          Revisa los campos marcados en rojo.
        </Callout>
      ) : null}

      <FormSection title="Identificación">
        <FormField
          label="Tipo de documento"
          required
          htmlFor="documentTypeCode"
          error={errors.documentTypeCode?.message}
        >
          <Controller
            control={control}
            name="documentTypeCode"
            render={({ field }) => (
              <Select
                value={field.value ?? ''}
                onValueChange={(value) => field.onChange(value ?? '')}
              >
                <SelectTrigger
                  id="documentTypeCode"
                  className="w-full"
                  aria-required="true"
                  aria-invalid={!!errors.documentTypeCode}
                >
                  <SelectValue>
                    {field.value
                      ? (catalogs.documentTypes.find((t) => t.code === field.value)?.name ??
                        'Elige un tipo')
                      : 'Elige un tipo'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {catalogs.documentTypes.map((type) => (
                    <SelectItem key={type.code} value={type.code}>
                      {type.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </FormField>
        <FormField
          label="Número de documento"
          required
          htmlFor="documentNumber"
          hint="Solo números y letras, sin puntos ni espacios."
          error={errors.documentNumber?.message}
        >
          <Input
            id="documentNumber"
            autoComplete="off"
            aria-required="true"
            aria-invalid={!!errors.documentNumber}
            {...register('documentNumber')}
          />
        </FormField>
      </FormSection>

      <FormSection title="Datos personales">
        <FormField label="Nombres" required htmlFor="firstNames" error={errors.firstNames?.message}>
          <Input
            id="firstNames"
            autoComplete="off"
            aria-required="true"
            aria-invalid={!!errors.firstNames}
            {...register('firstNames')}
          />
        </FormField>
        <FormField label="Apellidos" required htmlFor="lastNames" error={errors.lastNames?.message}>
          <Input
            id="lastNames"
            autoComplete="off"
            aria-required="true"
            aria-invalid={!!errors.lastNames}
            {...register('lastNames')}
          />
        </FormField>
        <FormField
          label="Fecha de nacimiento"
          required
          htmlFor="birthDate"
          hint="Debe tener entre 4 y 25 años."
          error={errors.birthDate?.message}
        >
          <Input
            id="birthDate"
            type="date"
            aria-required="true"
            aria-invalid={!!errors.birthDate}
            {...register('birthDate')}
          />
        </FormField>
        <FormField label="Género" required htmlFor="genderCode" error={errors.genderCode?.message}>
          <Controller
            control={control}
            name="genderCode"
            render={({ field }) => (
              <Select
                value={field.value ?? ''}
                onValueChange={(value) => field.onChange(value ?? '')}
              >
                <SelectTrigger
                  id="genderCode"
                  className="w-full"
                  aria-required="true"
                  aria-invalid={!!errors.genderCode}
                >
                  <SelectValue>
                    {field.value
                      ? (catalogs.genders.find((g) => g.code === field.value)?.name ??
                        'Elige un género')
                      : 'Elige un género'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {catalogs.genders.map((gender) => (
                    <SelectItem key={gender.code} value={gender.code}>
                      {gender.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </FormField>
      </FormSection>

      <FormSection title="Contacto">
        <div className="sm:col-span-2">
          <FormField
            label="Correo electrónico"
            required
            htmlFor="email"
            hint="A este correo le llega la invitación para activar su cuenta."
            error={errors.email?.message}
          >
            <Input
              id="email"
              type="email"
              autoComplete="off"
              aria-required="true"
              aria-invalid={!!errors.email}
              {...register('email')}
            />
          </FormField>
        </div>
        <FormField label="Teléfono" optional htmlFor="phone" error={errors.phone?.message}>
          <Input id="phone" type="tel" autoComplete="off" {...register('phone')} />
        </FormField>
        <FormField label="Dirección" optional htmlFor="address" error={errors.address?.message}>
          <Input id="address" autoComplete="off" {...register('address')} />
        </FormField>
      </FormSection>

      <FormSection title="Residencia">
        <FormField
          label="Localidad"
          required
          htmlFor="localityId"
          error={errors.localityId?.message}
        >
          <Controller
            control={control}
            name="localityId"
            render={({ field }) => (
              <Select
                value={field.value ? String(field.value) : ''}
                onValueChange={(value) => {
                  field.onChange(value ? Number(value) : undefined);
                  // Si cambian de localidad, el barrio elegido antes ya no aplica.
                  resetField('neighborhoodId');
                }}
              >
                <SelectTrigger
                  id="localityId"
                  className="w-full"
                  aria-required="true"
                  aria-invalid={!!errors.localityId}
                >
                  <SelectValue>
                    {field.value
                      ? (catalogs.localities.find((l) => l.id === field.value)?.name ??
                        'Elige una localidad')
                      : 'Elige una localidad'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {catalogs.localities.map((locality) => (
                    <SelectItem key={locality.id} value={String(locality.id)}>
                      {locality.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </FormField>
        <FormField
          label="Barrio"
          required
          htmlFor="neighborhoodId"
          hint="Solo muestra los barrios de la localidad elegida."
          error={errors.neighborhoodId?.message}
        >
          <Controller
            control={control}
            name="neighborhoodId"
            render={({ field }) => (
              <Select
                value={field.value ? String(field.value) : ''}
                onValueChange={(value) => field.onChange(value ? Number(value) : undefined)}
                disabled={neighborhoods.length === 0}
              >
                <SelectTrigger
                  id="neighborhoodId"
                  className="w-full"
                  aria-required="true"
                  aria-invalid={!!errors.neighborhoodId}
                >
                  <SelectValue>
                    {field.value
                      ? (neighborhoods.find((n) => n.id === field.value)?.name ?? 'Elige un barrio')
                      : 'Elige un barrio'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {neighborhoods.map((neighborhood) => (
                    <SelectItem key={neighborhood.id} value={String(neighborhood.id)}>
                      {neighborhood.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </FormField>
      </FormSection>

      <FormSection title="Datos académicos">
        <FormField label="Grado" required htmlFor="gradeCode" error={errors.gradeCode?.message}>
          <Controller
            control={control}
            name="gradeCode"
            render={({ field }) => (
              <Select
                value={field.value ?? ''}
                onValueChange={(value) => field.onChange(value ?? '')}
              >
                <SelectTrigger
                  id="gradeCode"
                  className="w-full"
                  aria-required="true"
                  aria-invalid={!!errors.gradeCode}
                >
                  <SelectValue>
                    {field.value
                      ? (catalogs.grades.find((g) => g.code === field.value)?.name ??
                        'Elige un grado')
                      : 'Elige un grado'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {catalogs.grades.map((grade) => (
                    <SelectItem key={grade.code} value={grade.code}>
                      {grade.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </FormField>
        <FormField label="Grupo" optional htmlFor="groupName" error={errors.groupName?.message}>
          <Input id="groupName" autoComplete="off" {...register('groupName')} />
        </FormField>
        {gradeCode === GRADUATION_GRADE ? (
          <CheckboxField
            className="sm:col-span-2"
            label="Por graduarse"
            hint="Solo aparece en grado 11. Lo deja en la campaña de graduados."
            {...register('readyToGraduate')}
          />
        ) : null}
      </FormSection>

      <div className="flex flex-wrap justify-end gap-2">
        <Link to="/admin/students" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
          Cancelar
        </Link>
        <Button type="submit" size="lg" disabled={isSubmitting}>
          {isSubmitting ? 'Guardando…' : 'Guardar estudiante'}
        </Button>
      </div>
    </form>
  );
}
