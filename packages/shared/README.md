# @nexoedu/shared

Tipos, enums, constantes y funciones puras compartidas entre `apps/api` y
`apps/web`. Sin dependencias de Nest, React ni Prisma (ver `contratos.md §2.3`).

## Uso

Después de clonar el repo, o después de cualquier cambio en este paquete,
hay que compilarlo una vez para que `apps/api` y `apps/web` vean los tipos
actualizados:

```sh
pnpm --filter @nexoedu/shared build
```

`pnpm dev` y `pnpm build` en la raíz ya construyen este paquete junto con las
demás apps gracias a `pnpm -r`, pero en desarrollo normal (`pnpm --filter api dev`
o `pnpm --filter web dev` sueltos) hay que recordar correr el build de arriba
a mano si se edita algo en `src/`.
