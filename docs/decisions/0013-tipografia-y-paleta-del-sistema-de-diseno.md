# 0013 — Tipografía y paleta del sistema de diseño (MIV 2024)

- **Estado:** Aceptada
- **Fecha:** 2026-12-11
- **Decide:** Habith (Scrum Master), con propuesta de José (HU-58)
- **¿Se aparta del PDF de arquitectura?:** No
- **Reemplaza:** la línea de tipografías de la ADR 0011 (Fredoka e Inter) y la paleta base de `sprint-0.md` (T0.9)

## Contexto
La ADR 0011 y el plan del Sprint 0 fijaban Fredoka para títulos e Inter para la UI, y una paleta tomada de la v1 (`#142334`, `#279b48`, `#ffea00`, `#f8f9fa`) con escalas 50–950. Al armar el sistema de diseño (HU-58), José lo alineó con el Manual de Identidad Visual 2024 de la Alcaldía de Barranquilla, que usa Volkswagen Serial (fuente con licencia) y Arial, y fija el verde institucional en `#279848`. Habith le había dado libertad para ajustar los colores y aprobó también el cambio de tipografía.

## Opciones
1. **Mantener Fredoka + Inter y la paleta de la v1:** lo que ya estaba escrito, pero se aleja de la identidad que va a usar la Alcaldía, que es quien recibe el sistema.
2. **Jost + Source Sans 3 y la paleta MIV 2024:** Jost es libre y se parece a Volkswagen Serial (geométrica); Source Sans 3 se lee mejor que Arial en tablas y formularios. Ambas vienen en `@fontsource-variable`, así que siguen sin depender de un CDN.

## Decisión
Opción 2. Tipografías: **Jost** (`--font-display`) para títulos, marca, botones y badges, y **Source Sans 3** (`--font-sans`) para el resto. Paleta base: azul `#142334`, verde `#279848`, amarillo `#ffea00`, lienzo `#f8f9fa`, con escalas 50–900. Los tokens viven en `apps/web/src/index.css` y el detalle en `docs/design-system.md`.

## Consecuencias
- No se borra lo anterior: `docs/design-system.md` guarda la tipografía y la paleta de antes (secciones "Paleta anterior" y "Tipografía anterior") con los pasos para volver.
- Volver a Fredoka + Inter es cambiar dos `@import`, dos variables de `@theme` y dos dependencias; no toca componentes.
- Cambios de color futuros se documentan en `docs/design-system.md` dejando el valor anterior, para no perder la trazabilidad.
