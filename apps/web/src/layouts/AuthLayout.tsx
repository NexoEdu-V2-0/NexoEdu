import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Propiedades de {@link AuthLayout}. */
export interface AuthLayoutProps {
  children: ReactNode;
  /** Centra el contenido (pantallas de resultado: cuenta activada, enlace no válido). */
  centered?: boolean;
}

/**
 * Marco de las pantallas públicas de cuenta (activación y, en S3,
 * restablecer contraseña), según las vistas Act* del diseño.
 *
 * - Escritorio (lg): a la izquierda el panel verde con el patrón del isotipo y
 *   el mensaje de NexoEdu; a la derecha el formulario con el logo arriba.
 * - Celular: el patrón ocupa toda la pantalla, el logo blanco va arriba y el
 *   formulario en una tarjeta blanca.
 *
 * El patrón es un SVG estático de `public/branding`, así no metemos SVG
 * grandes dentro del código.
 */
export function AuthLayout({ children, centered = false }: AuthLayoutProps) {
  return (
    <div className="relative flex min-h-dvh bg-white">
      <img
        src="/branding/auth-pattern-mobile.svg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 size-full object-cover lg:hidden"
      />

      <aside className="relative hidden basis-[58%] overflow-hidden text-white lg:flex">
        <img
          src="/branding/auth-pattern.svg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 size-full object-cover"
        />
        {/* Sombra verde abajo a la izquierda para que el texto se lea sobre el patrón. */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-[70%] bg-[radial-gradient(ellipse_85%_75%_at_0%_100%,rgb(12_66_39/0.92)_0%,rgb(12_66_39/0.7)_45%,rgb(12_66_39/0)_80%)]"
        />
        <div className="relative flex flex-1 flex-col justify-end px-14 pt-12 pb-16">
          <div className="max-w-[540px]">
            <div aria-hidden="true" className="mb-8 flex">
              <span className="h-2 w-16 rounded-l bg-danger-700" />
              <span className="h-2 w-16 bg-baq-yellow-400" />
              <span className="h-2 w-16 rounded-r bg-baq-green-500" />
            </div>
            <p className="font-brand text-5xl leading-[1.12] font-extrabold xl:text-[58px]">
              Los datos de cada estudiante, al día.
            </p>
            <p className="mt-7 max-w-[470px] text-lg leading-relaxed text-baq-green-50">
              Colegios de Barranquilla conectados para mantener actualizada la información de sus
              estudiantes y egresados.
            </p>
          </div>
        </div>
      </aside>

      <div className="relative flex flex-1 flex-col lg:items-center lg:px-14">
        <header className="flex h-22 items-center justify-center lg:h-auto lg:w-full lg:max-w-[400px] lg:justify-start lg:pt-9">
          <img src="/nexoedu-logo-negative-nobg.svg" alt="NexoEdu" className="h-[39px] lg:hidden" />
          <img
            src="/nexoedu-logo-color-nobg.svg"
            alt="NexoEdu"
            className="hidden h-[39px] lg:block"
          />
        </header>

        <main className="flex flex-1 px-4 pb-4 lg:w-full lg:max-w-[400px] lg:items-center lg:px-0 lg:pb-0">
          <div
            className={cn(
              'flex w-full flex-col gap-4 self-start rounded-[20px] bg-white px-5 py-6 shadow-[0_12px_32px_rgb(8_40_24/0.28)]',
              'lg:max-w-[400px] lg:self-center lg:gap-5 lg:rounded-none lg:p-0 lg:shadow-none',
              centered && 'text-center',
            )}
          >
            {children}
          </div>
        </main>

        <footer className="hidden w-full max-w-[400px] pb-8 text-[13px] text-muted-foreground lg:block">
          © 2026 Alcaldía de Barranquilla · Secretaría de Educación
        </footer>
      </div>
    </div>
  );
}
