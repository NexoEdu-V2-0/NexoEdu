# 0001 — Monorepo nuevo y reescritura portando desde la v1

- **Estado:** Aceptada
- **Fecha:** 2026-12-08
- **Decide:** Habith (Scrum Master) con el equipo
- **¿Se aparta del PDF de arquitectura?:** No (el PDF no cubre repositorio ni frontend)

## Contexto
La v1 (Express sin ORM, JS vanilla con Vite) no encaja con NestJS + Prisma + Next.js. Su repo es público y tiene credenciales versionadas. La v2 maneja datos de menores.

## Opciones
1. **Fork de la v1:** conserva historial, pero un fork de un repo público queda público y arrastra código que no sobrevive.
2. **Repos separados front/back:** independencia, pero duplica CI y desincroniza tipos.
3. **Monorepo nuevo y privado:** `apps/api`, `apps/web`, `packages/shared`, `docs/`.

## Decisión
Opción 3, en `NexoEdu-V2-0/NexoEdu`. La estructura nace de los generadores oficiales y la lógica se porta pieza por pieza desde la v1: SQL de elegibilidad de campañas, métricas, las 45 reglas de negocio, catálogos (localidades, 187 barrios) como semillas, flujos de pantalla e identidad visual. La v1 queda solo de lectura.

## Consecuencias
- Cada historia de Jira que porte algo lo indica ("Portar X de la v1") y el plan referencia `docs/context/V1.md`.
- No se copian CSV, dumps ni nada con datos reales o contraseñas.
