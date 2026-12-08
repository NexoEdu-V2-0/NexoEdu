# 0003 — Monolito modular en capas, multitenant por schema

- **Estado:** Aceptada
- **Fecha:** 2026-12-08
- **Decide:** Habith (Scrum Master)
- **¿Se aparta del PDF de arquitectura?:** No. Le pone nombre a lo que propone el PDF: una sola aplicación NestJS con módulos por dominio.

## Contexto
El equipo es junior y la fecha límite es el 10 de enero de 2027. Hace falta un estilo de código fácil de entender, de explicar en la sustentación y de mantener entre 5 personas.

## Opciones
1. **Microservicios:** escalan por separado, pero suman despliegue, red y consistencia distribuida. Es demasiado para el equipo y la fecha.
2. **Hexagonal o clean architecture completa:** dominio aislado con puertos y adaptadores, pero con mucha ceremonia (interfaces, mappers, capas extra) para un equipo junior.
3. **Monolito modular en capas:** una app NestJS, módulos por dominio y Controller → Service → Repository. Es simple, es el estándar de NestJS y es fácil de defender.

## Decisión
Opción 3: **monolito modular en NestJS con arquitectura en capas y aislamiento multitenant por schema de PostgreSQL.**
- `Controller`: rutas, DTOs y validación. Sin lógica de negocio.
- `Service`: reglas de negocio y orquestación. Sin SQL ni Prisma directo.
- `Repository`: acceso a datos con Prisma, obteniendo el cliente de `CorePrismaService` o de `TenantPrismaFactory`.
- La lógica compleja va en funciones puras dentro del módulo, con pruebas unitarias.
- Los módulos se comunican solo por servicios exportados; nada de importar repositorios de otro módulo.

## Consecuencias
- Un solo despliegue y un solo pipeline de CI.
- Si algún día un módulo necesita escalar aparte (p. ej. importaciones), los límites de módulo facilitan extraerlo.
- La revisión de cada PR verifica que cada capa respete su responsabilidad.
