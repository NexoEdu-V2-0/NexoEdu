import { CalendarDays, Megaphone } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Card } from './card';

/**
 * Lista de tarjetas de campaña: una por fila en celular y dos en tablet. En
 * escritorio se acomodan las que quepan y se reparten la fila completa. Con pocas
 * campañas no se estiran: las columnas vacías guardan su lugar.
 */
export function CampaignCardGrid({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      className={cn(
        'grid gap-4 md:grid-cols-2 xl:grid-cols-[repeat(auto-fill,minmax(var(--spacing-campaign-card),1fr))]',
        className,
      )}
      {...props}
    />
  );
}

/** Propiedades de la tarjeta de campaña. */
export interface CampaignCardProps {
  title: string;
  description: string;
  /** Portada. Sin imagen se pinta el fondo por defecto con el megáfono. */
  imageUrl?: string | null;
  /** Badges de origen y estado, encima del título. */
  badges?: ReactNode;
  /** Fechas ya formateadas ("12/12/2026 – 31/01/2027"). */
  dates: string;
  /** Acciones o nota al pie de la tarjeta. */
  children?: ReactNode;
}

/**
 * Tarjeta de campaña: portada, badges, título, descripción, fechas y acciones.
 * La usan la lista del admin y del superadmin, la vista previa del formulario y
 * Mis campañas; cada pantalla pone sus badges y sus acciones.
 */
export function CampaignCard({
  title,
  description,
  imageUrl,
  badges,
  dates,
  children,
}: CampaignCardProps) {
  return (
    <Card className="h-full gap-0 py-0 text-[15px]">
      {imageUrl ? (
        // La portada adorna: el título ya dice qué campaña es, así que va sin texto alternativo.
        <img
          src={imageUrl}
          alt=""
          loading="lazy"
          className="h-campaign-cover w-full shrink-0 object-cover"
        />
      ) : (
        <div
          data-slot="campaign-cover"
          className="flex h-campaign-cover w-full shrink-0 items-center justify-center bg-linear-to-br from-baq-blue-100 to-baq-blue-50 text-text-muted"
        >
          <Megaphone className="size-10" aria-hidden="true" />
        </div>
      )}
      <div className="flex flex-1 flex-col gap-2 p-4">
        {badges ? <div className="flex flex-wrap gap-1.5">{badges}</div> : null}
        <h3 className="font-brand text-lg leading-snug font-semibold wrap-anywhere text-baq-blue-600">
          {title}
        </h3>
        <p className="line-clamp-2 leading-normal wrap-anywhere text-text-secondary">
          {description}
        </p>
        <p className="flex items-center gap-1.5 text-sm text-text-secondary">
          <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
          {dates}
        </p>
        {children ? <div className="mt-auto pt-1">{children}</div> : null}
      </div>
    </Card>
  );
}
