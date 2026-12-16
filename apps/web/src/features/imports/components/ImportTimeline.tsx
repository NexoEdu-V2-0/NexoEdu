import { Check } from 'lucide-react';
import type { ImportTimelineEvent } from '../imports.rules';

/**
 * Línea de tiempo del lote: un círculo verde con check por evento, unidos por
 * una línea.
 *
 * @param events Eventos en orden (ver `importTimeline`).
 */
export function ImportTimeline({ events }: { events: ImportTimelineEvent[] }) {
  return (
    <ol>
      {events.map((event, index) => (
        <li key={event.title} className="flex gap-3">
          <div className="flex flex-col items-center">
            <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-baq-green-500 text-white">
              <Check className="size-4" aria-hidden="true" />
            </span>
            {index < events.length - 1 ? (
              <span aria-hidden="true" className="min-h-5 w-0.5 flex-1 bg-baq-green-200" />
            ) : null}
          </div>
          <div className="pb-4">
            <p className="font-semibold">{event.title}</p>
            <p className="mt-0.5 text-sm leading-normal wrap-anywhere text-text-secondary">
              {event.detail}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
