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
| Utilidad `cn` (shadcn) | `apps/web/src/lib/utils.ts` |
| Configuración shadcn/ui | `apps/web/components.json` |
| Alias `@/` | `apps/web/tsconfig.json` y `apps/web/vite.config.ts` |
| Vitrina interna | `apps/web/src/pages/DesignSystemPage.tsx` (ruta `/design-system`, sin enlace en el menú) |
| Montaje global de toasts | `apps/web/src/main.tsx` (`<Toaster />`) |
| Assets de marca | `apps/web/public/` |

### Assets disponibles (`apps/web/public/`)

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

Los componentes base están en `apps/web/src/components/ui/`. Se adaptan a los tokens de `index.css` (no estilos ad hoc por pantalla).

| Componente | Archivo | Uso |
|---|---|---|
| `BrandStripe` | `BrandStripe.tsx` | Franja tricolor institucional (azul/amarillo/verde). |
| `Button` | `Button.tsx` | Botón base (`primary`, `accent`, `highlight`, `outline`, `ghost`). |
| `Input` | `Input.tsx` | Campo de texto; soporta `hasError`. |
| `Select` | `Select.tsx` | Selector con opciones y placeholder; soporta `hasError`. |
| `Card` | `Card.tsx` | Contenedor base (`card`, `interactive`, `institutional`). |
| `InfoCard` | `InfoCard.tsx` | Card compacta para metadatos (ícono + etiqueta + valor). |
| `CampaignCard` | `CampaignCard.tsx` | Card de campaña (portada, estado, descripción, pie). Recibe `status` con el enum del contrato (`DRAFT`, `ACTIVE`, `CLOSED`) y `isUpcoming` para mostrar "Programada" cuando una campaña activa aún no inicia. |
| `Badge` | `Badge.tsx` | Etiqueta de estado/categoría. |
| `FreshnessChip` | `FreshnessChip.tsx` | Vigencia de dato (`GREEN`, `YELLOW`, `RED`) con texto + color. |
| `Table` / `TablePagination` | `Table.tsx` | Tabla base y paginación. |
| `Dialog` | `Dialog.tsx` | Modal accesible simple (cierra por X, fondo y Escape). |
| `Toaster` | `Toaster.tsx` | Contenedor Sonner (patrón shadcn/ui). |
| `Skeleton` | `Skeleton.tsx` | Placeholder de carga. |
| `EmptyState` | `EmptyState.tsx` | Estado vacío con acción opcional. |
| `FormField` | `FormField.tsx` | Label + control + ayuda/error. |

### Notas de implementación

- `FreshnessChip` usa un tipo local `FreshnessLight` en `apps/web/src/types/freshness.ts` con `TODO(T2.11)` para reemplazarlo por el tipo de `@nexoedu/shared` cuando llegue en S2.
- `Toaster` se monta una vez en `apps/web/src/main.tsx`; en pantallas se usa `toast()` de `sonner`.
- `Dialog` usa botón de cierre con ícono (X) y `aria-label="Cerrar"`; el encabezado mantiene la X en la esquina superior derecha también en móvil.
- Los imports internos usan alias `@/` para rutas cross-folder y relativos solo cuando comparten el mismo nivel.

---

## 6. Patrones de UI

### Cards

- **Base (`.card`):** contenedor con borde sutil, radio `2xl`, sombra suave y padding responsive.
- **Interactiva (`.card-interactive`):** misma base + hover (borde/acento y elevación leve).
- **Institucional (`.card-institutional`):** base + borde superior azul.
- **Campaign card:** anatomía de 3 zonas: portada (`h-40`), cuerpo (título + badge + descripción) y pie (avatares/fecha/estado + chevron).
- **Info card:** layout horizontal compacto para metadatos.

### Formularios

- Labels con `.label` (Jost, azul institucional).
- Inputs/selects con `.input`/`.select`, foco visible y estado de error (`hasError`/`aria-invalid`).
- El `select` usa chevron personalizado con espacio a la derecha para evitar que el ícono nativo quede pegado al borde.

### Estados de interfaz

- **Carga:** `Skeleton`.
- **Vacío:** `EmptyState`.
- **Error/feedback:** `toast()` + mensajes claros en español.
- **Vigencia:** `FreshnessChip` (verde/amarillo/rojo) con etiqueta de texto.

---

## 7. Accesibilidad y responsive

- Diseño mobile-first; revisar pantallas/componentes nuevos a **360px** de ancho.
- Focus visible en controles interactivos.
- No usar solo color para comunicar estado.
- `Dialog`: `role="dialog"`, `aria-modal="true"`, nombre por título, cierre con Escape.
- Evitar `dangerouslySetInnerHTML` e `innerHTML` (regla del proyecto).

---

## 8. Vitrina

La ruta `/design-system` muestra los componentes base y variantes (botones, campos, badges, freshness chips, tabla/paginación, cards, dialog, toast, skeleton y empty state). Sirve como referencia visual y punto de validación manual; no se enlaza en el menú.
