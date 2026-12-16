import { Badge } from './badge';
import { Card } from './card';
import { cn } from '@/lib/utils';
import type { CampaignStatus } from '@/types/campaign';

// Lo que se ve en la card. "upcoming" no existe en la base: es una campaña
// ACTIVE cuya fecha de inicio todavía no llega (el contrato dice que el estado
// también se calcula por fechas).
type CampaignDisplayState = 'draft' | 'upcoming' | 'active' | 'closed';

/** Avatar pequeño mostrado en el pie de la card. */
export interface CampaignCardAvatar {
  /** Iniciales de la persona. */
  initials: string;
  /** Clases de color para el círculo. */
  colorClassName: string;
}

/** Propiedades de la card de campaña. */
export interface CampaignCardProps {
  /** Nombre de la campaña. */
  title: string;
  /** Descripción corta. */
  description: string;
  /** Estado de la campaña según la base (`DRAFT`, `ACTIVE` o `CLOSED`). */
  status: CampaignStatus;
  /** `true` si la campaña está activa pero su fecha de inicio aún no llega. */
  isUpcoming?: boolean;
  /** URL de imagen de portada (stock/real). Si no se envía, se muestra un ícono. */
  imageUrl?: string;
  /** Texto alternativo de la imagen de portada. */
  imageAlt?: string;
  /** Texto del pie (por ejemplo fecha o porcentaje). */
  footerText?: string;
  /** Color del texto del pie. */
  footerTextClassName?: string;
  /** Avatares de participantes. */
  avatars?: CampaignCardAvatar[];
  /** Texto extra junto a los avatares (ej. "+42"). */
  extraCount?: string;
  /** Acción al hacer clic. */
  onClick?: () => void;
}

const statusConfig: Record<
  CampaignDisplayState,
  {
    label: string;
    badgeVariant: 'green' | 'yellow' | 'blue';
    coverClassName: string;
    iconClassName: string;
  }
> = {
  draft: {
    label: 'Borrador',
    badgeVariant: 'blue',
    coverClassName: 'bg-bg-media text-baq-blue-300',
    iconClassName: '',
  },
  active: {
    label: 'En curso',
    badgeVariant: 'green',
    coverClassName: 'bg-bg-media text-baq-blue-200 group-hover:bg-baq-blue-100',
    iconClassName: '',
  },
  upcoming: {
    label: 'Programada',
    badgeVariant: 'yellow',
    coverClassName: 'bg-baq-blue-50 text-baq-blue-300',
    iconClassName: '',
  },
  closed: {
    label: 'Finalizada',
    badgeVariant: 'blue',
    coverClassName: 'bg-bg-media text-baq-blue-300',
    iconClassName: '',
  },
};

/** Traduce el estado de la base al estado que se muestra en la card. */
function toDisplayState(status: CampaignStatus, isUpcoming: boolean): CampaignDisplayState {
  if (status === 'DRAFT') return 'draft';
  if (status === 'CLOSED') return 'closed';
  return isUpcoming ? 'upcoming' : 'active';
}

/** Ícono de portada según el estado de la campaña. */
function CampaignCoverIcon({ status }: { status: CampaignDisplayState }) {
  if (status === 'draft') {
    return (
      <svg
        className="h-10 w-10"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      >
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
      </svg>
    );
  }

  if (status === 'upcoming') {
    return (
      <svg
        className="h-10 w-10"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      >
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    );
  }

  if (status === 'closed') {
    return (
      <svg
        className="h-10 w-10"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      >
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <polyline points="22 4 12 14.01 9 11.01" />
      </svg>
    );
  }

  return (
    <svg
      className="h-10 w-10"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
      <line x1="16" y1="8" x2="19" y2="8" />
      <line x1="16" y1="11" x2="19" y2="11" />
      <line x1="16" y1="14" x2="19" y2="14" />
    </svg>
  );
}

/**
 * Card de campaña (referencia MIV 2024).
 * Muestra portada, título, estado, descripción y pie con contexto.
 */
export function CampaignCard({
  title,
  description,
  status,
  isUpcoming = false,
  imageUrl,
  imageAlt,
  footerText,
  footerTextClassName = 'text-text-muted',
  avatars,
  extraCount,
  onClick,
}: CampaignCardProps) {
  const displayState = toDisplayState(status, isUpcoming);
  const config = statusConfig[displayState];

  return (
    <Card
      className="group cursor-pointer gap-0 py-0 transition-all duration-200 hover:-translate-y-0.5 hover:ring-baq-green-500/60"
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
    >
      {imageUrl ? (
        <div className="h-[110px] w-full overflow-hidden bg-bg-media">
          <img
            src={imageUrl}
            alt={imageAlt ?? title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        </div>
      ) : (
        <div
          className={cn(
            'flex h-[110px] w-full items-center justify-center transition-colors',
            config.coverClassName,
          )}
        >
          <CampaignCoverIcon status={displayState} />
        </div>
      )}

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="flex items-start justify-between gap-3">
            <h3
              className="truncate font-brand text-[17px] font-semibold text-baq-blue-600"
              title={title}
            >
              {title}
            </h3>
            <Badge variant={config.badgeVariant} className="shrink-0">
              {config.label}
            </Badge>
          </div>
          <p className="mt-2 line-clamp-2 text-sm leading-normal text-text-secondary">
            {description}
          </p>
        </div>

        <div className="mt-3 flex items-center justify-between">
          {avatars && avatars.length > 0 ? (
            <div className="flex -space-x-2">
              {avatars.map((avatar) => (
                <span
                  key={avatar.initials}
                  className={cn(
                    'flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold ring-2 ring-white',
                    avatar.colorClassName,
                  )}
                >
                  {avatar.initials}
                </span>
              ))}
              {extraCount ? (
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-baq-blue-100 text-[10px] font-bold text-baq-blue-600 ring-2 ring-white">
                  {extraCount}
                </span>
              ) : null}
            </div>
          ) : (
            <span className={cn('text-[13px]', footerTextClassName)}>{footerText}</span>
          )}

          <svg
            className="h-4 w-4 text-baq-blue-600 transition-transform duration-200 group-hover:translate-x-1"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            aria-hidden="true"
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </div>
      </div>
    </Card>
  );
}
