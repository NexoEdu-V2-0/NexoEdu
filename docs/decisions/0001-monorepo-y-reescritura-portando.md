# 0001 — Monorepo nuevo y reescritura portando desde la v1

- **Estado:** Aceptada
- **Fecha:** 2026-12-08
- **Decide:** Habith (Scrum Master) con el equipo
- **¿Se aparta del PDF de arquitectura?:** No (el PDF no cubre repositorio ni frontend)

## Contexto
La v1 (Express sin ORM, JS vanilla con Vite) no encaja con NestJS + Prisma + el nuevo frontend (Next.js en ese momento; desde el 9 dic es React + Vite, ver ADR 0011). Su repositorio tiene problemas de seguridad que no deben heredarse. La v2 maneja datos de menores.

## Opciones
1. **Fork de la v1:** conserva historial, pero un fork de un repo público queda público y arrastra código que no sobrevive.
2. **Repos separados front/back:** independencia, pero duplica CI y desincroniza tipos.
3. **Monorepo nuevo:** `apps/api`, `apps/web`, `packages/shared`, `docs/`.

## Decisión
Opción 3, en `NexoEdu-V2-0/NexoEdu`. La estructura nace de los generadores oficiales y la lógica se porta pieza por pieza desde la v1: SQL de elegibilidad de campañas, métricas, las 45 reglas de negocio, catálogos (localidades, 187 barrios) como semillas, flujos de pantalla e identidad visual. La v1 queda solo de lectura.

## Consecuencias
- Cada historia de Jira que porte algo lo indica ("Portar X de la v1"). El análisis detallado de la v1 se guarda fuera del repositorio, en los archivos internos del equipo.
- El repositorio de la v2 es público desde el 8 dic 2026 (necesario para las reglas de protección de ramas en el plan gratuito), así que nunca se suben secretos, datos reales ni detalles de vulnerabilidades.
- No se copian CSV, dumps ni nada con datos reales o contraseñas.
