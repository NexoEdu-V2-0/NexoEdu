// Configuración de ESLint para todo el monorepo (formato "flat config" de ESLint 9+).
// Se corre desde cada app con `pnpm lint`; ESLint busca este archivo subiendo carpetas.
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  // Lo que se genera o se compila no se revisa: no lo escribimos nosotros.
  {
    ignores: ['**/dist/**', '**/coverage/**', '**/node_modules/**', '**/src/generated/**'],
  },

  // Reglas base para todo el código TypeScript (API, web y shared).
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      // `any` apaga el chequeo de tipos. Si no sabes el tipo, usa `unknown` y valídalo.
      '@typescript-eslint/no-explicit-any': 'error',
      // Los console.log olvidados terminan en los logs de producción. Solo es un aviso
      // porque en main.ts y en scripts sí tiene sentido usarlo (ver más abajo).
      'no-console': 'warn',
    },
  },

  // En el arranque de la API y en los scripts de consola, imprimir es justo lo que queremos.
  {
    files: ['apps/api/src/main.ts', '**/scripts/**/*.ts'],
    rules: { 'no-console': 'off' },
  },

  // API: nadie crea su propio PrismaClient (ADR 0003). Se usa CorePrismaService
  // o TenantPrismaFactory, que son los únicos que pueden importarlo.
  {
    files: ['apps/api/src/**/*.ts'],
    ignores: [
      'apps/api/src/core/prisma/**',
      'apps/api/src/tenant-platform/**',
      // TODO(T0.5): borrar esta línea cuando PrismaService pase a src/core/prisma.
      'apps/api/src/prisma/**',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/generated/**'],
              importNames: ['PrismaClient'],
              message:
                'No importes PrismaClient directo. Usa CorePrismaService (public) o TenantPrismaFactory (colegio).',
            },
          ],
        },
      ],
    },
  },

  // Web: las reglas que trae la plantilla de React + Vite.
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Avisa si un archivo exporta componentes mezclados con otras cosas,
      // porque así el recargado en caliente de Vite pierde el estado de la página.
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },

  // Siempre al final: apaga las reglas de estilo que ya resuelve Prettier.
  prettier,
);
