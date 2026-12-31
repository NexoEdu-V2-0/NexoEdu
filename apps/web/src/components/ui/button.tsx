// Componente de shadcn/ui (estilo base-nova). Se puede actualizar con el CLI de shadcn;
// si lo haces, conserva los cambios marcados con comentarios (variantes institucionales, alturas).
import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

// Medidas del sistema de diseño: radio de 10 px, texto de 15 px en semibold y,
// deshabilitado, fondo blanco con texto apagado (más legible que bajar la opacidad).
const buttonClasses = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-[10px] border border-transparent bg-clip-padding text-[15px] font-semibold whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:border-border disabled:bg-white disabled:text-baq-blue-300 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/80',
        // Variantes institucionales (MIV 2024): verde de acento y amarillo con texto azul,
        // que es la única combinación con buen contraste sobre ese amarillo.
        // Verde 600 y no el oficial (500): con texto blanco el 500 no llega al contraste AA.
        accent: 'bg-baq-green-600 text-white hover:bg-baq-green-700',
        highlight: 'bg-baq-yellow-400 font-semibold text-baq-blue-600 hover:bg-baq-yellow-300',
        outline:
          'border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground',
        ghost:
          'hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50',
        destructive:
          'bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40',
        link: 'text-primary underline-offset-4 hover:underline',
        // Rojo sólido: solo para quitar acceso, y siempre dentro de un diálogo de confirmación.
        danger: 'bg-danger-700 text-white hover:bg-danger-700/90',
        // Los dos de las pantallas de cuenta, que van sobre fotos: verde para la acción
        // principal (al enviar se queda verde, no blanco) y vidrio para la secundaria.
        brand:
          'bg-baq-green-600 font-bold text-white shadow-[0_12px_28px_rgb(8_40_24/0.35)] hover:bg-baq-green-700 focus-visible:ring-white/55 disabled:border-transparent disabled:bg-baq-green-600 disabled:text-white disabled:opacity-85',
        glass:
          'bg-white/15 text-white backdrop-blur-[14px] hover:bg-white/25 focus-visible:ring-white/55',
        // Acciones de texto dentro de una fila de tabla (Desactivar, Reenviar invitación, Activar).
        text: 'text-baq-blue-600 underline-offset-4 hover:underline',
        'text-danger': 'text-danger-700 underline-offset-4 hover:underline',
        'text-accent': 'text-baq-green-600 underline-offset-4 hover:underline',
      },
      size: {
        // 40 px de alto: cómodo para tocar en un celular de 360 px.
        default:
          'h-10 gap-2 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3',
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        // 44 px: el que usan las pantallas con acciones principales (carga masiva).
        lg: 'h-11 gap-2 px-5 has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4',
        // 56 px y radio de 18 px: botones de las pantallas de cuenta, iguales a sus campos.
        xl: 'h-14 gap-2.5 rounded-[18px] px-6 text-[17px] short:h-12 shorter:h-11 wide:h-16 wide:text-lg',
        // Sin relleno a los lados: para las variantes de texto dentro de una fila.
        inline: 'h-8 gap-1.5 px-0',
        icon: 'size-8',
        'icon-xs':
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        'icon-sm':
          'size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg',
        'icon-lg': 'size-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

/**
 * Clases de un botón, para darle aspecto de botón a otro elemento (por ejemplo,
 * un `Link`). Añadido: pasan por `cn` para que las de la variante reemplacen a las
 * de la base; sin eso un `Link` outline quedaba con `border-transparent` y
 * `border-border` a la vez, y el borde no se veía.
 *
 * @param props Variante, tamaño y clases extra.
 * @returns Las clases ya combinadas.
 */
function buttonVariants(props?: Parameters<typeof buttonClasses>[0]): string {
  return cn(buttonClasses(props));
}

function Button({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonClasses>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
