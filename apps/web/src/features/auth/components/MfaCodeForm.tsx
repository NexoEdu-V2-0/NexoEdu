import { zodResolver } from '@hookform/resolvers/zod';
import { ErrorCode, type MfaVerifyRequest } from '@nexoedu/shared';
import { LoaderCircle } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { CodeInput } from '@/components/ui/code-input';
import { CODE_LENGTH } from '@/components/ui/code-input.rules';
import { ApiError } from '@/lib/api/client';
import { authErrorMessage } from '../auth-errors';
import { mfaCodeSchema } from '../mfa.rules';

/** Propiedades de {@link MfaCodeForm}. */
export interface MfaCodeFormProps {
  submitLabel: string;
  /** Envía el código. Si lanza un error, el formulario lo muestra. */
  onCode: (code: string) => Promise<void>;
}

/**
 * Código de 6 dígitos sobre las fotos: lo usan el login y la configuración. Se envía
 * solo al completar los seis; el botón queda para reintentar si falla la red.
 */
export function MfaCodeForm({ submitLabel, onCode }: MfaCodeFormProps) {
  const {
    control,
    handleSubmit,
    resetField,
    setError,
    setFocus,
    formState: { errors, isSubmitting, submitCount },
  } = useForm<MfaVerifyRequest>({
    resolver: zodResolver(mfaCodeSchema),
    defaultValues: { code: '' },
  });

  async function onSubmit({ code }: MfaVerifyRequest) {
    try {
      await onCode(code);
    } catch (error) {
      // Un código que la API ya revisó no vuelve a servir; si falló la red, sí.
      if (error instanceof ApiError) resetField('code');
      setError('root', { message: codeErrorMessage(error) });
      setFocus('code');
    }
  }

  const message = errors.root?.message ?? errors.code?.message;
  const submit = handleSubmit(onSubmit);
  return (
    <form
      className="flex flex-col gap-[18px] short:gap-3 shorter:gap-2.5"
      onSubmit={submit}
      noValidate
    >
      {message ? (
        <Callout key={submitCount} tone="danger" glass className="auth-shake">
          {message}
        </Callout>
      ) : null}
      <Controller
        control={control}
        name="code"
        render={({ field }) => (
          <CodeInput
            {...field}
            onChange={(code) => {
              field.onChange(code);
              if (code.length === CODE_LENGTH) void submit();
            }}
            tone="glass"
            aria-label="Código de verificación"
            aria-invalid={!!message}
            // Mientras se revisa no se puede cambiar: saldría un segundo envío.
            readOnly={isSubmitting}
            autoFocus
            className="mx-auto"
          />
        )}
      />
      <Button type="submit" variant="brand" size="xl" disabled={isSubmitting}>
        {isSubmitting ? (
          <>
            <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
            Verificando…
          </>
        ) : (
          submitLabel
        )}
      </Button>
    </form>
  );
}

/** El login responde 401 `MFA_CODE_INVALID` y la activación 400; para la persona es lo mismo. */
function codeErrorMessage(error: unknown): string {
  const isBadCode =
    error instanceof ApiError &&
    (error.code === ErrorCode.MFA_CODE_INVALID || error.code === ErrorCode.VALIDATION_FAILED);
  return isBadCode
    ? 'El código no es válido o ya venció. Espera a que la app muestre uno nuevo.'
    : authErrorMessage(error);
}
