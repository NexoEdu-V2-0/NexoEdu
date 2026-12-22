// Componente de shadcn/ui (estilo base-nova) con textos en español. Los números son
// botones y no enlaces, porque cada pantalla cambia la página con su propia función.
import { ChevronLeftIcon, ChevronRightIcon, MoreHorizontalIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';

function Pagination({ className, ...props }: ComponentProps<'nav'>) {
  return (
    <nav
      aria-label="Paginación"
      data-slot="pagination"
      className={cn('flex justify-center', className)}
      {...props}
    />
  );
}

function PaginationContent({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="pagination-content"
      className={cn('flex items-center sm:gap-1', className)}
      {...props}
    />
  );
}

function PaginationItem(props: ComponentProps<'li'>) {
  return <li data-slot="pagination-item" {...props} />;
}

function PaginationButton({
  isActive,
  ...props
}: ComponentProps<typeof Button> & { isActive?: boolean }) {
  return (
    <Button
      variant={isActive ? 'default' : 'ghost'}
      size="icon-lg"
      aria-current={isActive ? 'page' : undefined}
      data-slot="pagination-button"
      {...props}
    />
  );
}

function PaginationPrevious(props: ComponentProps<typeof PaginationButton>) {
  return (
    <PaginationButton aria-label="Página anterior" {...props}>
      <ChevronLeftIcon aria-hidden="true" />
    </PaginationButton>
  );
}

function PaginationNext(props: ComponentProps<typeof PaginationButton>) {
  return (
    <PaginationButton aria-label="Página siguiente" {...props}>
      <ChevronRightIcon aria-hidden="true" />
    </PaginationButton>
  );
}

function PaginationEllipsis({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      aria-hidden="true"
      data-slot="pagination-ellipsis"
      className={cn('flex size-9 items-center justify-center text-text-muted', className)}
      {...props}
    >
      <MoreHorizontalIcon className="size-4" />
    </span>
  );
}

export {
  Pagination,
  PaginationButton,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
};
