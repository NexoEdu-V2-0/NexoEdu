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
| Fondo de página | `--color-bg-subtle` | `#F0F3F7` | Fondo de las páginas con sesión (`AppShell`), para que las tarjetas blancas resalten. |
| Lienzo | `--color-bg-canvas` | `#F8F9FA` | Zonas suaves dentro de tarjetas y diálogos. |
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
| `Button` | `button.tsx` | Variantes de shadcn (`default`, `outline`, `secondary`, `ghost`, `destructive`, `link`) más las institucionales `accent` (verde) y `highlight` (amarillo con texto azul). Radio de 10 px, texto de 15 px en semibold. Alto de 40 px (`default`) o 44 px (`lg`, el de las acciones principales). Deshabilitado: fondo blanco, borde suave y texto `blue-300`. `accent` usa `green-600`: con texto blanco, `green-500` no llega a AA. |
| `Input` | `input.tsx` | Campo de texto de 40 px, borde `border-strong`, radio de 10 px y texto de 15 px. El error se marca con `aria-invalid` (borde rojo). |
| `NativeSelect` / `NativeSelectOption` | `native-select.tsx` | Selector nativo: funciona directo con `register` de react-hook-form y en el celular abre el selector del sistema. |
| `Card` y partes | `card.tsx` | Contenedor base de radio 16 px (`CardHeader`, `CardTitle`, `CardContent`, `CardFooter`…). |
| `Badge` | `badge.tsx` | Píldora de 13 px con borde. Variantes de shadcn más las institucionales `blue`, `green`, `yellow` (fondo `yellow-200`, texto `yellow-800`, borde `yellow-500`) y `red`. |
| `Table` y partes | `table.tsx` | Piezas de tabla; para listas usa `DataTable`. |
| `Dialog` y partes | `dialog.tsx` | Modal accesible (foco atrapado, Escape, botón X). Se controla con `open` y `onOpenChange`. |
| `Skeleton` | `skeleton.tsx` | Placeholder de carga, en `blue-100` para que se vea sobre el fondo gris. |
| `DropdownMenu` y partes | `dropdown-menu.tsx` | Menú de opciones junto a un botón, con teclado. |
| `Drawer` y partes | `drawer.tsx` | Panel deslizable sobre el `drawer` de Base UI: se cierra al deslizar o con Escape y atrapa el foco. Tiene añadida la prop `container`. |
| `Field` y partes, `Label`, `Separator` | `field.tsx`, `label.tsx`, `separator.tsx` | Estructura de formularios (etiqueta, ayuda, error). |

### Propios (armados con los de shadcn)

| Componente | Archivo | Uso |
|---|---|---|
| `FormField` | `form-field.tsx` | Atajo de `Field`: etiqueta (15 px) + control + ayuda o error (13 px). Con error, etiqueta y texto en rojo. |
| `DataTable` / `DataTablePagination` | `data-table.tsx` | Tabla con columnas y filas, y paginación del servidor. Columnas ordenables opcionales (`sortable`, `sort`, `onSortChange`, convención `campo` / `-campo`), `minWidth` para desplazarse de lado en el celular y resumen "Mostrando 1–10 de 118 · Página 1 de 12". |
| `EmptyState` | `empty-state.tsx` | Estado vacío con ícono y acción opcionales. |
| `FreshnessChip` | `freshness-chip.tsx` | Vigencia de dato (`GREEN`, `YELLOW`, `RED`) con texto + color. |
| `BrandStripe` | `brand-stripe.tsx` | Franja tricolor institucional. `variant` `blue` (por defecto) o `red` (junto a fondos azules, donde el tercio azul se perdería; `PageHeader` la usa debajo de 1024 px, bajo la cabecera azul) y `thickness` en px (6 por defecto). |
| `Toaster` | `sonner.tsx` | Contenedor de Sonner; se monta una vez en `main.tsx` y en pantallas se usa `toast()`. |
| `InfoCard` | `info-card.tsx` | Card compacta para metadatos: etiqueta + valor, con ícono opcional. |
| `CheckboxField` | `checkbox.tsx` | Casilla con etiqueta, ayuda y error (aceptación de la política). Usa el `input type="checkbox"` nativo con los tokens del sistema, no el `Checkbox` de shadcn: así se conecta directo con `register` de react-hook-form y el navegador da el teclado y el lector de pantalla. Se dejó nativo a propósito (16 dic). |
| `Textarea` / `CharacterCount` | `textarea.tsx` | Área de texto con las mismas medidas y estados que `Input`, y contador de caracteres en formato es-CO. Es un `textarea` nativo con clases, igual que el de shadcn. Se dejó nativo a propósito (16 dic). |
| `PlainTextViewer` | `plain-text-viewer.tsx` | Texto largo escrito por una persona (la política) con su propio scroll; siempre como texto, nunca HTML. |
| `SectionCard` | `section-card.tsx` | Card con título para agrupar secciones de un formulario. |
| `CampaignCard` | `campaign-card.tsx` | Card de campaña (portada, estado, descripción, pie). Recibe `status` con el enum del contrato (`DRAFT`, `ACTIVE`, `CLOSED`) e `isUpcoming`. |
| `SuccessConfirmation` / `SuccessCheck` | `success-confirmation.tsx` | Confirmación de una acción del estudiante: círculo y chulo que se dibujan (0,5 s + 0,3 s), saludo, mensaje y, solo si la API devolvió datos nuevos, la vigencia que pasa de la anterior a la actual. No bloquea: se cierra cuando la persona quiera. |
| `IntroAnimation` / `CountUp` | `intro-animation.tsx` | Entrada de los tableros: las cifras suben desde cero y las barras (`data-bar`, o `data-bar="up"` en columnas) y anillos (`data-arc`) se llenan en 0,9 s, una sola vez. «menos de 5» y «—» no se animan. Con «reducir movimiento» no hay animación y el lector de pantalla solo recibe el valor final. |

### Notas de implementación

- `FreshnessChip` usa un tipo local `FreshnessLight` en `apps/web/src/types/freshness.ts` con `TODO(T2.11)` para reemplazarlo por el tipo de `@nexoedu/shared` cuando llegue en S2.
- Los íconos son de `lucide-react`.
- Los imports usan el alias `@/` (`@/components/ui/button`).

---

## 6. Patrones de UI

### Cards

- **Base:** `Card` de shadcn (borde sutil y radio `xl`); el padding se ajusta con `className`.
- **Tarjetas de una lista** (`CampaignCard` y `ListCard`): borde `border-strong`, sombra `shadow-card-hover` y al menos 24 px entre una y otra. Sin eso no se ve bien dónde termina cada una.
- **Campaign card:** anatomía de 3 zonas: portada (110 px), cuerpo (título Jost de 17 px + badge + descripción de 14 px) y pie (avatares o texto de 13 px + chevron).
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
| `SidebarContent` | Marca, entidad, menú y cuenta; lo comparten los dos anteriores. Escritorio: marca · entidad · navegación · tarjeta de la cuenta. Celular (`variant="mobile"`): marca · isla de la cuenta · navegación · entidad abajo. |
| `AccountCard` / `AccountIsland` | `AccountMenu.tsx`. Nombre y correo (sin rol) con avatar de iniciales. La tarjeta del sidebar son dos botones que se ven como uno: abre el popover y cierra sesión; colapsada queda solo el avatar y la salida va en el popover. La isla del celular es un botón de ancho completo con flecha; su popover queda pegado debajo. El popover (fondo `blue-500`, sin cabecera) tiene la sección "Cuenta" con "Mi perfil" solo para el estudiante, un separador y "Cerrar sesión". |
| `AppHeader` | 64 px. Escritorio: fondo blanco con borde, colegio en verde / sección en Jost. Celular: fondo azul, botón de menú y título. A la derecha, un `role="toolbar"` reservado para acciones rápidas (la campana de HU-50F). |
| `PageHeader` | Banda gris con el título de cada página, debajo de la cabecera (no es parte de ella): franja arriba (roja debajo de 1024 px, donde la cabecera es azul; azul en escritorio), "Volver a…" opcional, h1 en Jost, línea de metadatos y acciones. |

La marca sale de la sesión: con colegio se muestra su nombre (con un ícono genérico hasta que exista su logo) y el superadmin ve la de la Alcaldía.

El menú de cada rol sale de `nav-items.ts`; el nombre de la sección en la cabecera también. El admin del colegio ve Estudiantes y Carga masiva; el estudiante no tiene menú (su "Mi perfil" va en el popover de la cuenta). El menú del celular mide 324 px (máximo 90 %) y deja detrás un velo azul al 55 %.

Chrome no recorta bien el desenfoque de la cabecera si hay un recorte redondeado dentro de otro. Si metes `AppShell` en un marco redondeado dentro de una `Card`, ponle `overflow-visible` a la `Card`.

---

## 8. Accesibilidad y responsive

- Diseño mobile-first; revisar pantallas/componentes nuevos a **360px** de ancho.
- Focus visible en controles interactivos.
- No usar solo color para comunicar estado.
- `Dialog` (Base UI): foco atrapado, nombre por `DialogTitle` y cierre con Escape.
- El layout tiene enlace "Saltar al contenido", foco visible sobre fondo azul y nombres accesibles también con el sidebar colapsado.
- Evitar `dangerouslySetInnerHTML` e `innerHTML` (regla del proyecto).
- **Barrido al iniciar sesión** (`LoginSweep`): solo al ingresar (incluidos el segundo paso y la activación de la cuenta), nunca al recargar ni al renovar la sesión. Panel azul con borde de ola verde y amarillo y el logo de NexoEdu (versión para fondo oscuro) en el centro (aparece con un fundido corto), de izquierda a derecha, 1,3 s. Con "reducir movimiento" se entra directo. No se usa para otros cambios de pantalla.

---

## 9. Vitrina

La ruta `/design-system` muestra los componentes base y variantes (botones, campos, badges, freshness chips, tabla/paginación, cards, dialog, toast, skeleton y empty state) y el layout completo en escritorio y en celular. Sirve como referencia visual y punto de validación manual; no se enlaza en el menú.
