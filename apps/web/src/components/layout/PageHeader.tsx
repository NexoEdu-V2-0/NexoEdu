import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { BrandStripe } from '@/components/ui/brand-stripe';

/** Propiedades de la banda de título de una página. */
export interface PageHeaderProps {
  /** Título de la página (h1). */
  title: string;
  /** Línea bajo el título: texto, badges o enlaces. */
  meta?: ReactNode;
  /** Botones de la página, a la derecha del título (abajo en el celular). */
  actions?: ReactNode;
  /** Enlace "Volver" arriba del título. */
  back?: { to: string; label: string };
}

/**
 * Banda gris con el título de la página, justo debajo de la cabecera. No es
 * parte de la cabecera: cada página la pone de primera en su contenido.
 *
 * Los márgenes negativos la estiran hasta el borde del área de contenido, que
 * en `AppShell` tiene `p-4` (celular) y `p-6` (escritorio).
 */
export function PageHeader({ title, meta, actions, back }: PageHeaderProps) {
  return (
    <div className="relative -mx-4 -mt-4 border-b border-border-subtle bg-bg-subtle px-4 pt-6 pb-4 md:-mx-6 md:-mt-6 md:px-6 md:pt-7 md:pb-5">
      {/* Debajo de 1024 px la cabecera es azul y el tercio azul de la franja se
          perdería contra ella: ahí va la roja, como en el diseño de 360 px. Con la
          cabecera blanca (escritorio) va la azul. */}
      <BrandStripe variant="red" className="absolute inset-x-0 top-0 lg:hidden" />
      <BrandStripe className="absolute inset-x-0 top-0 hidden lg:flex" />
      <div className="flex flex-col gap-1">
        {back ? (
          <Link
            to={back.to}
            className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-sm font-semibold text-baq-blue-600 outline-none hover:text-baq-blue-500 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {back.label}
          </Link>
        ) : null}
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-[1_1_260px]">
            <h1 className="font-brand text-2xl leading-tight font-semibold wrap-anywhere text-baq-blue-600 md:text-[28px]">
              {title}
            </h1>
            {meta ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 leading-normal text-text-secondary">
                {meta}
              </div>
            ) : null}
          </div>
          {actions ? <div className="flex flex-wrap gap-2.5">{actions}</div> : null}
        </div>
      </div>
    </div>
  );
}
