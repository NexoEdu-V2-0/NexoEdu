import { InitialsAvatar, type InitialsAvatarProps } from '@/components/ui/initials-avatar';
import { schoolInitials } from '@/lib/initials';
import { cn } from '@/lib/utils';

/** Escudo del colegio en las listas; sin logo, sus iniciales. */
export function SchoolMark({
  name,
  logoUrl,
  size = 'md',
}: {
  name: string;
  logoUrl?: string | null;
  size?: InitialsAvatarProps['size'];
}) {
  if (!logoUrl) {
    return (
      <InitialsAvatar initials={schoolInitials(name)} shape="square" size={size} tone="neutral" />
    );
  }
  // Decorativo: el nombre va escrito al lado.
  return (
    <img
      src={logoUrl}
      alt=""
      className={cn(
        'shrink-0 rounded-[10px] border border-border-subtle bg-white object-contain p-0.5',
        size === 'md' ? 'size-12' : 'size-10',
      )}
    />
  );
}
