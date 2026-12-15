# Sistema de diseño NexoEdu

> **Versión:** 2.0 (identidad NexoEdu + Manual de Identidad Visual 2024 de Barranquilla)  
> **Marco normativo:** Ley 2345 de 2023 ("Chao Marcas de Gobierno") y Manual de Identidad Visual (MIV 2024) de la Alcaldía Distrital de Barranquilla — Secretaría Distrital de Educación.  
> **Contexto técnico:** `apps/web` (SPA con React + Vite, Tailwind CSS v4 con `@tailwindcss/vite`). Tokens en `apps/web/src/index.css` (`@theme`). Fuentes con `@fontsource-variable/jost` y `@fontsource-variable/source-sans-3`.

---

## 1. Principios

1. **Identidad dual equilibrada.** NexoEdu mantiene cercanía y claridad para rectoría, administración y estudiantes, dentro de la sobriedad y permanencia institucional exigidas por la Alcaldía de Barranquilla.
2. **Cero artificios sobre la marca.** No se aplican degradados, sombras paralelas ni distorsiones sobre los logos de NexoEdu o la identidad distrital (MIV 2024, sección 4.1).
3. **Accesibilidad (WCAG 2.1 AA/AAA).** Las combinaciones de color deben cumplir contraste mínimo AA para texto normal (≥ 4.5:1). Los estados no se comunican solo con color (ej.: `FreshnessChip` incluye texto).
4. **Componentes base reutilizables.** Desde S1 no se crean botones, inputs ni colores por fuera de los tokens y componentes base.

---

## 2. Dónde vive en el código

| Qué | Ruta |
|---|---|
| Tokens y estilos base | `apps/web/src/index.css` |
| Componentes base | `apps/web/src/components/ui/` |
| Layout de la app | `apps/web/src/components/layout/` |
| Utilidad `cn` (shadcn) | `apps/web/src/lib/utils.ts` |
| Configuración shadcn/ui | `apps/web/components.json` |
| Alias `@/` | `apps/web/tsconfig.json` y `apps/web/vite.config.ts` |
| Vitrina interna | `apps/web/src/pages/DesignSystemPage.tsx` (ruta `/design-system`, sin enlace en el menú) |
| Montaje global de toasts | `apps/web/src/main.tsx` (`<Toaster />`) |
| Assets de marca | `apps/web/public/` |

### Assets disponibles (`apps/web/public/`)

- `branding/alcaldia/alcaldia-isotipo-negative.svg`: isotipo de la Alcaldía en negativo, para el sidebar.
- `branding/alcaldia/alcaldia-isotipo.svg`: isotipo de la Alcaldía a color.
- `branding/alcaldia/alcaldia-logo-horizontal.svg` y `alcaldia-logo-horizontal-negative.svg`: logo horizontal de la Alcaldía, a color y en negativo.
- `favicon.svg`: favicon (derivado del asset de ícono entregado).
- `nexoedu-logo-color.svg`: logo horizontal color (con fondo original del SVG).
- `nexoedu-logo-color-nobg.svg`: logo horizontal color, sin fondo.
- `nexoedu-logo-negative-nobg.svg`: logo horizontal negativo (blanco + verde), sin fondo, para fondos oscuros.
- `nexoedu-isotipo-color.svg`: isotipo color (con fondo original del SVG).
- `nexoedu-isotipo-color-nobg.svg`: isotipo color, sin fondo.
- `nexoedu-isotipo-negative-nobg.svg`: isotipo negativo (blanco + verde), sin fondo, para fondos oscuros.

---

## 3. Sistema cromático (tokens)

Definidos en `@theme` dentro de `apps/web/src/index.css`.

| Rol | Token | HEX | Uso |
|---|---|---|---|
| Azul institucional (primario) | `--color-baq-blue-600` | `#142334` | Botones primarios, encabezados, sidebar, texto principal. |
| Verde institucional (acento) | `--color-baq-green-500` | `#279848` | Confirmación/acción positiva, badges activos, acento de marca. |
| Amarillo institucional (vibrante) | `--color-baq-yellow-400` | `#FFEA00` | Indicadores/llamados de atención, estado programado, franja tricolor. |
| Lienzo | `--color-bg-canvas` | `#F8F9FA` | Fondo general de la app. |
| Superficie | `--color-bg-surface` | `#FFFFFF` | Cards, tablas, modales, formularios. |
| Media fallback | `--color-bg-media` | `#E4E7EC` | Cabecera de cards cuando no hay imagen. |
| Borde suave | `--color-border-subtle` | `#D9E1EB` | Bordes de contenedores. |
| Borde fuerte | `--color-border-strong` | `#B3C3D7` | Campos y bordes con más contraste. |
| Texto principal | `--color-text-primary` | `#142334` | Texto principal. |
| Texto secundario | `--color-text-secondary` | `#3D5168` | Texto de apoyo. |
| Texto muted | `--color-text-muted` | `#64778D` | Metadatos/ayudas. |

También existen escalas `50–900` para azul, verde y amarillo (`--color-baq-blue-*`, `--color-baq-green-*`, `--color-baq-yellow-*`), tokens de estado (`--color-status-success/warning/danger/info`) y tonos de apoyo para error (`--color-danger-50/100/200/700`). Ningún componente usa hex a mano ni la paleta por defecto de Tailwind (`red-*`, `gray-*`…): todo sale de estos tokens.

### Paleta anterior (plan del Sprint 0)

El plan pedía partir de la identidad de la v1. Se deja aquí para poder volver a ella si hace falta (ver ADR 0013):

| Rol | Token del plan | HEX |
|---|---|---|
| Azul (navy) | `navy-600` | `#142334` |
| Verde | `green-500` | `#279b48` |
| Amarillo | `yellow-400` | `#ffea00` |
| Superficie | `surface` | `#f8f9fa` |

El plan pedía escalas `50–950`; la paleta entregada llega hasta `900`. El cambio de verde (`#279b48` → `#279848`) viene del Manual de Identidad Visual 2024 de la Alcaldía.

### Reglas de contraste

- **Amarillo `#FFEA00`:** no usar como texto sobre blanco ni con texto blanco encima. Usar texto azul institucional `#142334`.
- **Texto blanco sobre verde:** desde `green-600`; `green-500` (3,7:1) no cumple AA.
- **Verde/azul institucional:** validar contraste según el fondo. Sobre azul oscuro, preferir blanco o verdes claros de la escala para texto.
- **Estados:** no depender solo del color; acompañar con texto/icono cuando aplique.

---

## 4. Tipografía

- **Display / títulos / marca (`--font-display`):** `Jost Variable` (`Jost`), fallback `system-ui`.
  - Uso: `h1`–`h4`, marca NexoEdu, botones, badges, etiquetas y cifras destacadas.
- **Cuerpo / UI (`--font-sans`):** `Source Sans 3 Variable` (`Source Sans 3`), fallback `system-ui`.
  - Uso: texto general, formularios, tablas, descripciones, datos.

Reglas base en `index.css`:
- `html` usa `--font-sans`.
- `h1`–`h4` y `.font-brand` usan `--font-display`.
- `table, .tabular-nums` usan números tabulares (`font-variant-numeric: tabular-nums`) para DANE, documentos, fechas y métricas.

### Tipografía anterior (ADR 0011 y plan del Sprint 0)

Antes eran **Fredoka** para títulos e **Inter** para la UI (`@fontsource/fredoka` y `@fontsource/inter`). Se cambiaron por Jost y Source Sans 3 para acercarnos al Manual de Identidad Visual 2024 (ver ADR 0013). Para volver: cambiar los dos `@import` del inicio de `index.css`, las variables `--font-display` y `--font-sans`, y las dependencias de `apps/web/package.json`.

---

## 5. Componentes base

Los componentes base están en `apps/web/src/components/ui/` y son de **shadcn/ui** (estilo `base-nova`, sobre Base UI). Los archivos van en minúscula con guiones, como los deja el CLI de shadcn. Sus colores salen de los tokens de `index.css`: las variables `--primary`, `--border`, `--muted`, etc. apuntan a la paleta MIV 2024, así que no hay que tocar cada componente para cambiar un color.

**Para agregar uno de shadcn:** `pnpm dlx shadcn@latest add <componente>` dentro de `apps/web`. Revisa que el import de `cn` quede como `@/lib/utils` y no instales `next-themes` (no usamos Next.js; el toast es nuestro `sonner.tsx`).

### De shadcn/ui

| Componente | Archivo | Uso |
|---|---|---|
| `Button` | `button.tsx` | Variantes de shadcn (`default`, `outline`, `secondary`, `ghost`, `destructive`, `link`) más las institucionales `accent` (verde) y `highlight` (amarillo con texto azul). Alto de 40 px para tocar bien en celular. `accent` usa `green-600`: con texto blanco, `green-500` no llega a AA. |
| `Input` | `input.tsx` | Campo de texto. El error se marca con `aria-invalid`. |
| `NativeSelect` / `NativeSelectOption` | `native-select.tsx` | Selector nativo: funciona directo con `register` de react-hook-form y en el celular abre el selector del sistema. |
| `Card` y partes | `card.tsx` | Contenedor base (`CardHeader`, `CardTitle`, `CardContent`, `CardFooter`…). |
| `Badge` | `badge.tsx` | Variantes de shadcn más las institucionales `blue`, `green`, `yellow` y `red`. |
| `Table` y partes | `table.tsx` | Piezas de tabla; para listas usa `DataTable`. |
| `Dialog` y partes | `dialog.tsx` | Modal accesible (foco atrapado, Escape, botón X). Se controla con `open` y `onOpenChange`. |
| `Skeleton` | `skeleton.tsx` | Placeholder de carga. |
| `DropdownMenu` y partes | `dropdown-menu.tsx` | Menú de opciones junto a un botón, con teclado. |
| `Drawer` y partes | `drawer.tsx` | Panel deslizable sobre el `drawer` de Base UI: se cierra al deslizar o con Escape y atrapa el foco. Tiene añadida la prop `container`. |
| `Field` y partes, `Label`, `Separator` | `field.tsx`, `label.tsx`, `separator.tsx` | Estructura de formularios (etiqueta, ayuda, error). |

### Propios (armados con los de shadcn)

| Componente | Archivo | Uso |
|---|---|---|
| `FormField` | `form-field.tsx` | Atajo de `Field`: etiqueta + control + ayuda o error en una sola línea. |
| `DataTable` / `DataTablePagination` | `data-table.tsx` | Tabla con columnas y filas, y paginación del servidor. |
| `EmptyState` | `empty-state.tsx` | Estado vacío con acción opcional. |
| `FreshnessChip` | `freshness-chip.tsx` | Vigencia de dato (`GREEN`, `YELLOW`, `RED`) con texto + color. |
| `BrandStripe` | `brand-stripe.tsx` | Franja tricolor institucional (azul/amarillo/verde). |
| `Toaster` | `sonner.tsx` | Contenedor de Sonner; se monta una vez en `main.tsx` y en pantallas se usa `toast()`. |
| `InfoCard` | `info-card.tsx` | Card compacta para metadatos (ícono + etiqueta + valor). |
| `CampaignCard` | `campaign-card.tsx` | Card de campaña (portada, estado, descripción, pie). Recibe `status` con el enum del contrato (`DRAFT`, `ACTIVE`, `CLOSED`) e `isUpcoming`. |

### Notas de implementación

- `FreshnessChip` usa un tipo local `FreshnessLight` en `apps/web/src/types/freshness.ts` con `TODO(T2.11)` para reemplazarlo por el tipo de `@nexoedu/shared` cuando llegue en S2.
- Los íconos son de `lucide-react`.
- Los imports usan el alias `@/` (`@/components/ui/button`).

---

## 6. Patrones de UI

### Cards

- **Base:** `Card` de shadcn (borde sutil y radio `xl`); el padding se ajusta con `className`.
- **Campaign card:** anatomía de 3 zonas: portada (`h-40`), cuerpo (título + badge + descripción) y pie (avatares/fecha/estado + chevron).
- **Info card:** layout horizontal compacto para metadatos.

### Formularios

- Cada campo va en `FormField` (o `Field` para casos especiales) con `Input` o `NativeSelect`.
- El error se marca con `aria-invalid` en el control y el mensaje en `FormField`.

### Estados de interfaz

- **Carga:** `Skeleton`.
- **Vacío:** `EmptyState`.
- **Error/feedback:** `toast()` + mensajes claros en español.
- **Vigencia:** `FreshnessChip` (verde/amarillo/rojo) con etiqueta de texto.

---

## 7. Layout de la aplicación

`AppShell` (`components/layout/AppShell.tsx`) arma todas las páginas privadas; `AppLayout` solo le pasa la sesión y la ruta. La vitrina usa el mismo componente.

| Componente | Qué hace |
|---|---|
| `AppSidebar` | Escritorio (desde 1024 px). Se contrae; colapsado se expande con un clic en los isotipos, en un espacio vacío o en el botón del borde (aparece al pasar el cursor o con el teclado). |
| `MobileSidebar` | Celular: panel desde la izquierda, sobre `Drawer`. |
| `SidebarContent` | Marca, menú y usuario; lo comparten los dos anteriores. En el pie, la tarjeta abre el menú de la cuenta (con "Cambiar contraseña" aún sin activar) y el icono cierra la sesión; colapsado, se cierra desde el menú. |
| `AppHeader` | Botón de menú (celular), organización, sección y un espacio `actions` para botones de la pantalla. Azul por debajo de 1024 px y blanco en escritorio. |

La marca sale de la sesión: con colegio se muestra su nombre (con un ícono genérico hasta que exista su logo) y el superadmin ve la de la Alcaldía.

El menú de cada rol sale de `nav-items.ts`; el nombre de la sección en la cabecera también.

Chrome no recorta bien el desenfoque de la cabecera si hay un recorte redondeado dentro de otro. Si metes `AppShell` en un marco redondeado dentro de una `Card`, ponle `overflow-visible` a la `Card`.

---

## 8. Accesibilidad y responsive

- Diseño mobile-first; revisar pantallas/componentes nuevos a **360px** de ancho.
- Focus visible en controles interactivos.
- No usar solo color para comunicar estado.
- `Dialog` (Base UI): foco atrapado, nombre por `DialogTitle` y cierre con Escape.
- El layout tiene enlace "Saltar al contenido", foco visible sobre fondo azul y nombres accesibles también con el sidebar colapsado.
- Evitar `dangerouslySetInnerHTML` e `innerHTML` (regla del proyecto).

---

## 9. Vitrina

La ruta `/design-system` muestra los componentes base y variantes (botones, campos, badges, freshness chips, tabla/paginación, cards, dialog, toast, skeleton y empty state) y el layout completo en escritorio y en celular. Sirve como referencia visual y punto de validación manual; no se enlaza en el menú.
