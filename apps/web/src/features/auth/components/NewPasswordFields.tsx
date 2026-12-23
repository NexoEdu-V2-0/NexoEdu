import { Lock } from 'lucide-react';
import { useState } from 'react';
import { useWatch, type UseFormReturn } from 'react-hook-form';
import { AuthField } from '@/components/auth/AuthField';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import type { NewPasswordFormValues } from '../password.schema';
import { PasswordRequirements } from './PasswordRequirements';

/** Propiedades de {@link NewPasswordFields}. */
export interface NewPasswordFieldsProps {
  form: UseFormReturn<NewPasswordFormValues>;
  /** Etiqueta del primer campo: "Contraseña" al activar, "Contraseña nueva" al restablecer. */
  label: string;
}

/**
 * Contraseña y confirmación de las pantallas de activar y restablecer. Los
 * requisitos salen al enfocar el primer campo; debajo del segundo avisa apenas
 * las dos coinciden.
 */
export function NewPasswordFields({ form, label }: NewPasswordFieldsProps) {
  const {
    register,
    control,
    formState: { errors },
  } = form;
  const [showRequirements, setShowRequirements] = useState(false);
  const password = useWatch({ control, name: 'password' }) ?? '';
  const confirmPassword = useWatch({ control, name: 'confirmPassword' }) ?? '';
  const match = confirmPassword.length > 0 && password === confirmPassword;

  return (
    <>
      {/* z-10: el globo tiene que quedar por encima del campo de confirmar. */}
      <div className="relative z-10">
        <AuthField label={label} id="password" icon={Lock} error={errors.password?.message}>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            tone="glass"
            aria-invalid={!!errors.password}
            aria-describedby={showRequirements ? 'password-requirements' : 'password-message'}
            onFocus={() => setShowRequirements(true)}
            {...register('password', { onBlur: () => setShowRequirements(false) })}
          />
          {showRequirements ? (
            <PasswordRequirements id="password-requirements" password={password} />
          ) : null}
        </AuthField>
      </div>

      <AuthField
        label="Confirma la contraseña"
        id="confirmPassword"
        icon={Lock}
        error={errors.confirmPassword?.message}
        success={match ? 'Las contraseñas coinciden.' : undefined}
      >
        <Input
          id="confirmPassword"
          type="password"
          autoComplete="new-password"
          tone="glass"
          aria-invalid={!!errors.confirmPassword}
          aria-describedby="confirmPassword-message"
          {...register('confirmPassword')}
        />
      </AuthField>
    </>
  );
}
