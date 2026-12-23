import { Lock } from 'lucide-react';

/** Explica por qué no está el botón de descarga en modo soporte. */
export function DownloadLockedNote({ children }: { children: string }) {
  return (
    <p className="flex items-start gap-2 text-sm text-text-secondary">
      <Lock className="mt-0.5 size-4 shrink-0 text-text-muted" aria-hidden="true" />
      {children}
    </p>
  );
}
