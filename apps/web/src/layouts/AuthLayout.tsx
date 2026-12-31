import { Outlet, useLocation } from 'react-router';
import { PhotoReel } from '@/components/auth/PhotoReel';
import { BrandStripe } from '@/components/ui/brand-stripe';
import { cn } from '@/lib/utils';

const COPYRIGHT = '© 2026 Alcaldía de Barranquilla · Secretaría de Educación';
// La versión blanca: la de tinta azul no se ve sobre las fotos.
const DISTRICT_LOGO = '/branding/alcaldia/alcaldia-logo-horizontal-negative.svg';

/**
 * Marco de las pantallas públicas de cuenta (iniciar sesión, recuperar y
 * restablecer contraseña, activar), según las vistas "Principales" del diseño.
 *
 * Las fotos cubren toda la pantalla con un velo azul encima. En escritorio (lg)
 * el mensaje de NexoEdu va a la izquierda y el formulario a la derecha; en el
 * celular queda el formulario, con el logo de NexoEdu arriba y el de la Alcaldía
 * al pie.
 *
 * Es una ruta padre (usa `Outlet`): al pasar del login a recuperar la contraseña
 * solo cambia el formulario y el carrete sigue donde iba.
 */
export function AuthLayout() {
  const isLogin = useLocation().pathname === '/login';

  return (
    // `clip` y no `hidden`: tapa el desborde del deslizamiento sin crear otro scroll.
    <div className="relative isolate flex min-h-dvh overflow-x-clip bg-baq-blue-600 text-white">
      <div aria-hidden="true" className="fixed inset-0 -z-10">
        <PhotoReel />
        <div className="auth-veil absolute inset-0" />
      </div>

      <aside className="hidden min-w-0 flex-1 flex-col justify-between gap-10 px-14 py-10 lg:flex">
        <div className="flex items-center gap-6 drop-shadow-[0_6px_18px_rgb(0_0_0/0.35)]">
          <img src="/nexoedu-logo-negative-nobg.svg" alt="NexoEdu" className="w-44" />
          <span aria-hidden="true" className="h-11 w-px bg-white/45" />
          <img src={DISTRICT_LOGO} alt="Alcaldía de Barranquilla" className="w-49" />
        </div>
        <div className="auth-stagger">
          <BrandStripe variant="red" thickness={8} className="w-48 rounded" />
          <p className="mt-6 max-w-[520px] font-brand text-[50px] leading-[1.1] font-extrabold text-shadow-[0_2px_14px_rgb(8_20_30/0.35)]">
            Los datos de cada estudiante, al día.
          </p>
          <p className="mt-4 max-w-[440px] text-lg leading-relaxed text-baq-green-50">
            Instituciones de Barranquilla conectadas para mantener actualizada la información de sus
            estudiantes y egresados.
          </p>
          <p className="mt-7 text-[13px] text-white/75">{COPYRIGHT}</p>
        </div>
      </aside>

      <div className="flex w-full min-w-0 flex-col px-6 pt-4 pb-4 lg:w-[470px] lg:py-10 lg:pr-18 lg:pl-0 wide:w-[600px] wide:pr-30">
        <header
          className={cn(
            'flex min-h-12 items-center justify-center pt-2 lg:hidden',
            isLogin && 'pt-7 short:pt-2',
          )}
        >
          <img
            src="/nexoedu-logo-negative-nobg.svg"
            alt="NexoEdu"
            className={cn(
              'w-33 drop-shadow-[0_6px_18px_rgb(0_0_0/0.35)]',
              isLogin && 'w-42 shorter:w-33',
            )}
          />
        </header>

        {/* En el celular el formulario queda un poco por encima del centro, como en el diseño. */}
        <div className="max-h-30 min-h-7 flex-1 short:min-h-2.5 lg:hidden" />
        <main className="flex w-full flex-col lg:my-auto">
          <Outlet />
        </main>
        <div className="min-h-4 flex-[1.4] short:min-h-2 lg:hidden" />

        <footer className="text-center text-xs text-white/70 lg:hidden shorter:hidden">
          <img
            src={DISTRICT_LOGO}
            alt="Alcaldía de Barranquilla"
            className="mx-auto mb-2 w-33 drop-shadow-[0_6px_18px_rgb(0_0_0/0.35)]"
          />
          {COPYRIGHT}
        </footer>
      </div>
    </div>
  );
}
