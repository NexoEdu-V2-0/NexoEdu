import { describe, expect, it } from 'vitest';
import { buttonVariants } from './button';

describe('buttonVariants', () => {
  it('el borde de outline reemplaza al transparente de la base (Links con aspecto de botón)', () => {
    const classes = buttonVariants({ variant: 'outline' }).split(' ');

    expect(classes).toContain('border-border');
    expect(classes).not.toContain('border-transparent');
  });

  it('las clases extra también reemplazan a las de la base', () => {
    expect(buttonVariants({ className: 'h-12' }).split(' ')).not.toContain('h-10');
  });
});
