# 0011 — Frontend en React + Vite (SPA) en lugar de Next.js

- **Estado:** Aceptada
- **Fecha:** 2026-12-09
- **Decide:** Habith (Scrum Master)
- **¿Se aparta del PDF de arquitectura?:** No (el PDF no nombra framework de frontend)
- **Reemplaza:** la parte de Next.js de la ADR 0001, la ADR 0002 y `docs/context/STACK.md`

## Contexto
El esqueleto del 8 dic arrancó la web con Next.js 16, pero eso nunca se decidió con el equipo y el PDF no lo pide. Habith definió el 9 dic que el frontend es React desplegado en Vercel. Todo el sistema es privado (detrás de login), así que no necesitamos renderizado en servidor ni SEO. El equipo es junior y la v1 ya usaba Vite.

## Opciones
1. **Seguir con Next.js:** servidor propio, App Router, server components y un `proxy.ts` que cambian entre versiones. Más conceptos para aprender sin ganancia real en una app privada.
2. **React + Vite como SPA:** el build da archivos estáticos (HTML, JS y CSS). Se sirven con cualquier servidor web, en Vercel o en un nginx de la Alcaldía. Menos piezas y lo mismo que conoce el equipo de la v1.

## Decisión
Opción 2: **React 19 + Vite + TypeScript**, con:
- **React Router** (modo datos, `createBrowserRouter`) para las rutas.
- **TanStack Query** para pedir datos a la API, **react-hook-form + zod** para formularios y **Tailwind v4** con `@tailwindcss/vite` para estilos.
- **Vitest** para pruebas.

El navegador siempre llama a `/api/...` en el **mismo dominio** del front, nunca a la API directo. Así la cookie `nx_refresh` (`SameSite=Strict`) y la CSP siguen igual que en el plan. Quién reenvía `/api` a la API depende del entorno, pero los tres hacen lo mismo (quitan el prefijo `/api`):

| Entorno | Quién hace el proxy de `/api` | Dónde está |
|---|---|---|
| Local (`pnpm dev`) | Servidor de desarrollo de Vite | `apps/web/vite.config.ts` (lee `API_URL`) |
| Pruebas (Vercel) | Rewrite de Vercel | `apps/web/vercel.json` (URL de Render fija) |
| Docker / Alcaldía | nginx dentro de la imagen de la web | `apps/web/nginx/default.conf.template` (lee `API_URL` al arrancar) |

La protección de rutas privadas, que en Next era `proxy.ts`, pasa a un componente `RequireAuth` de React Router que intenta `POST /api/auth/refresh` al cargar la app. La seguridad real la sigue poniendo la API.

## Consecuencias
- `API_URL` ya no llega al navegador ni a Vercel: solo la usan el proxy de Vite y nginx. Si algún día el navegador necesita una variable, va con prefijo `VITE_` y se lee solo en `src/config/env.ts`. Todo lo `VITE_*` queda público en el bundle.
- En Vercel la URL de la API vive en `vercel.json`, porque ese archivo no lee variables de entorno. Cambiar de API en pruebas es un commit.
- Las cabeceras de seguridad (CSP y demás, HU-13) se declaran en `vercel.json` y en la plantilla de nginx, no en `next.config.ts`. El build de Vite no mete scripts en línea, así que `script-src 'self'` funciona sin nonce.
- La imagen Docker de la web es nginx sin root sirviendo `dist/` en el puerto 3000. Ya no hay servidor Node para la web.
- Tipografías con `@fontsource` (Fredoka e Inter) en vez de `next/font`.
- En Vercel hay que cambiar el *Framework Preset* a Vite. `vercel.json` ya lo declara.
