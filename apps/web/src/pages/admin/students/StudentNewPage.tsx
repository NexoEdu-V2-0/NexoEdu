import { zodResolver } from '@hookform/resolvers/zod';
import { ErrorCode, type CatalogsResponse, type CreateStudentRequest } from '@nexoedu/shared';
import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, buttonVariants } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { CheckboxField } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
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
      <div className="mx-auto flex w-full min-w-[320px] max-w-[1200px] flex-col gap-5">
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
          <NativeSelect
            id="documentTypeCode"
            className="w-full"
            aria-required="true"
            aria-invalid={!!errors.documentTypeCode}
            defaultValue=""
            {...register('documentTypeCode')}
          >
            <NativeSelectOption value="">Elige un tipo</NativeSelectOption>
            {catalogs.documentTypes.map((type) => (
              <NativeSelectOption key={type.code} value={type.code}>
                {type.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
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
          <NativeSelect
            id="genderCode"
            className="w-full"
            aria-required="true"
            aria-invalid={!!errors.genderCode}
            defaultValue=""
            {...register('genderCode')}
          >
            <NativeSelectOption value="">Elige un género</NativeSelectOption>
            {catalogs.genders.map((gender) => (
              <NativeSelectOption key={gender.code} value={gender.code}>
                {gender.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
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
          <NativeSelect
            id="localityId"
            className="w-full"
            aria-required="true"
            aria-invalid={!!errors.localityId}
            defaultValue=""
            {...register('localityId', {
              valueAsNumber: true,
              // Si cambian de localidad, el barrio elegido antes ya no aplica.
              onChange: () => resetField('neighborhoodId'),
            })}
          >
            <NativeSelectOption value="">Elige una localidad</NativeSelectOption>
            {catalogs.localities.map((locality) => (
              <NativeSelectOption key={locality.id} value={locality.id}>
                {locality.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        <FormField
          label="Barrio"
          required
          htmlFor="neighborhoodId"
          hint="Solo muestra los barrios de la localidad elegida."
          error={errors.neighborhoodId?.message}
        >
          <NativeSelect
            id="neighborhoodId"
            className="w-full"
            aria-required="true"
            aria-invalid={!!errors.neighborhoodId}
            disabled={neighborhoods.length === 0}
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
      </FormSection>

      <FormSection title="Datos académicos">
        <FormField label="Grado" required htmlFor="gradeCode" error={errors.gradeCode?.message}>
          <NativeSelect
            id="gradeCode"
            className="w-full"
            aria-required="true"
            aria-invalid={!!errors.gradeCode}
            defaultValue=""
            {...register('gradeCode')}
          >
            <NativeSelectOption value="">Elige un grado</NativeSelectOption>
            {catalogs.grades.map((grade) => (
              <NativeSelectOption key={grade.code} value={grade.code}>
                {grade.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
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
