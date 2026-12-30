import { useState } from 'react';
import {
  AVATAR_SIZES,
  InitialsAvatar,
  type InitialsAvatarProps,
} from '@/components/ui/initials-avatar';
import { schoolInitials } from '@/lib/initials';
import { cn } from '@/lib/utils';

/** Escudo del colegio en las listas; sin logo o si la imagen no carga, sus iniciales. */
export function SchoolMark({
  name,
  logoUrl,
  size = 'md',
}: {
  name: string;
  logoUrl?: string | null;
  size?: InitialsAvatarProps['size'];
}) {
  // Guardamos cuál URL falló y no un simple sí/no: así, si llega otro escudo, se intenta de nuevo.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (!logoUrl || logoUrl === failedUrl) {
    return (
      <InitialsAvatar initials={schoolInitials(name)} shape="square" size={size} tone="neutral" />
    );
  }
  // Decorativo: el nombre va escrito al lado.
  return (
    <img
      src={logoUrl}
      alt=""
      onError={() => setFailedUrl(logoUrl)}
      className={cn(
        'shrink-0 rounded-[10px] border border-border-subtle bg-white object-contain p-0.5',
        AVATAR_SIZES[size],
      )}
    />
  );
}
