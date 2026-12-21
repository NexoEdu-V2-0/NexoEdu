import { StudentStatus, type CatalogItem, type StudentDetail } from '@nexoedu/shared';
import { X } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useUpdateStudent } from '@/features/students/api';
import {
  buildAcademicUpdate,
  GRADUATION_GRADE,
  STUDENT_STATUS_VIEW,
  toAcademicForm,
  type AcademicFormValues,
} from '@/features/students/students.rules';
import { toastApiError } from '@/lib/api/errors';

/** Propiedades del diálogo de datos académicos. */
export interface EditAcademicDialogProps {
  student: StudentDetail;
  grades: CatalogItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Cambia grado, grupo, estado y "por graduarse". El colegio no se puede cambiar. */
export function EditAcademicDialog({ open, onOpenChange, ...props }: EditAcademicDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto rounded-2xl p-6 text-[15px] sm:max-w-[520px]"
      >
        {/* El formulario se monta al abrir, así siempre parte de los datos actuales. */}
        <AcademicForm {...props} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function AcademicForm({
  student,
  grades,
  onClose,
}: Pick<EditAcademicDialogProps, 'student' | 'grades'> & { onClose: () => void }) {
  const update = useUpdateStudent(student.id);
  const { register, handleSubmit, control, setValue } = useForm<AcademicFormValues>({
    defaultValues: toAcademicForm(student),
  });
  const gradeCode = useWatch({ control, name: 'gradeCode' });

  async function onSubmit(values: AcademicFormValues) {
    const changes = buildAcademicUpdate(student, values);
    if (!changes) {
      onClose();
      return;
    }
    try {
      await update.mutateAsync(changes);
      toast.success('Cambios guardados');
      onClose();
    } catch (error) {
      toastApiError(error);
    }
  }

  return (
    <>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <DialogTitle className="font-brand text-[22px] font-semibold text-baq-blue-600">
            Editar datos académicos
          </DialogTitle>
          <DialogDescription className="mt-1.5 text-[15px] text-text-secondary">
            {student.firstNames} {student.lastNames} · {student.documentTypeCode}{' '}
            {student.documentNumber}
          </DialogDescription>
        </div>
        <DialogClose
          aria-label="Cerrar"
          render={<Button variant="ghost" size="icon-lg" className="-mt-1 -mr-2" />}
        >
          <X aria-hidden="true" />
        </DialogClose>
      </div>

      <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="flex flex-wrap items-start gap-4 *:min-w-0 *:flex-[1_1_180px]">
          <FormField label="Grado" htmlFor="edit-grade">
            <Controller
              control={control}
              name="gradeCode"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={(value) => {
                    const next = value ?? '';
                    field.onChange(next);
                    if (next !== GRADUATION_GRADE) setValue('readyToGraduate', false);
                  }}
                >
                  <SelectTrigger id="edit-grade" className="w-full">
                    <SelectValue>
                      {grades.find((g) => g.code === field.value)?.name ?? field.value}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {grades.map((grade) => (
                      <SelectItem key={grade.code} value={grade.code}>
                        {grade.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>
          <FormField
            label="Grupo"
            optional
            htmlFor="edit-group"
            hint="Déjalo vacío para quitar el grupo."
          >
            <Input id="edit-group" autoComplete="off" {...register('groupName')} />
          </FormField>
        </div>

        {student.status === StudentStatus.ALUMNI ? null : (
          <FormField
            label="Estado"
            htmlFor="edit-status"
            hint="Aquí solo cambias entre activo e inactivo. Un inactivo no sale en la lista si no lo filtras."
          >
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={(value) => field.onChange(value ?? StudentStatus.ACTIVE)}
                >
                  <SelectTrigger id="edit-status" className="w-full">
                    <SelectValue>
                      {STUDENT_STATUS_VIEW[field.value]?.label ?? field.value}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {[StudentStatus.ACTIVE, StudentStatus.INACTIVE].map((status) => (
                      <SelectItem key={status} value={status}>
                        {STUDENT_STATUS_VIEW[status].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>
        )}

        <CheckboxField
          label="Por graduarse"
          hint="Solo en grado 11. Si pasas a otro grado, se desmarca sola."
          disabled={gradeCode !== GRADUATION_GRADE}
          {...register('readyToGraduate')}
        />

        <p className="text-[13px] text-text-muted">
          El colegio no se cambia desde aquí. Cada cambio queda en el historial del estudiante.
        </p>

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" size="lg" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" size="lg" disabled={update.isPending}>
            {update.isPending ? 'Guardando…' : 'Guardar cambios'}
          </Button>
        </div>
      </form>
    </>
  );
}
