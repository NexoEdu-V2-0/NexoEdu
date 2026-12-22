import { X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { graduatedMessage, studentCount, type GraduationResult } from '../graduation.rules';

/** Avisos con el resultado de graduar. Cada uno se cierra por separado. */
export function GraduationNotices({ result }: { result: GraduationResult }) {
  const { graduated, skipped } = result;
  return (
    <div role="status" className="flex flex-col gap-4">
      {graduated.length > 0 ? (
        <Notice
          tone="success"
          title={`Se ${graduated.length === 1 ? 'graduó' : 'graduaron'} ${studentCount(graduated.length)}`}
        >
          <p>{graduatedMessage(graduated)}</p>
        </Notice>
      ) : null}
      {skipped.length > 0 ? (
        <Notice
          tone="warning"
          title={`${studentCount(skipped.length)} no se ${skipped.length === 1 ? 'pudo' : 'pudieron'} graduar`}
        >
          <ul className="my-1 list-disc pl-5">
            {skipped.map(({ student, reason }) => (
              <li key={student.id} className="wrap-anywhere">
                <strong>
                  {student.lastNames}, {student.firstNames}
                </strong>
                : {reason}
              </li>
            ))}
          </ul>
          <p>Revisa sus datos en «Editar» y vuelve a intentarlo.</p>
        </Notice>
      ) : null}
    </div>
  );
}

function Notice({
  tone,
  title,
  children,
}: {
  tone: 'success' | 'warning';
  title: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div className="relative">
      <Callout tone={tone} title={title} className="pr-14">
        {children}
      </Callout>
      <Button
        variant="ghost"
        size="icon-lg"
        aria-label={`Cerrar aviso: ${title}`}
        className="absolute top-0 right-1"
        onClick={() => setOpen(false)}
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}
