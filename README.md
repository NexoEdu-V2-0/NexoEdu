# NexoEdu

**A multi-school platform that keeps student and graduate records up to date, runs data-collection campaigns and turns that data into indicators for the city's education office.**

[![CI](https://github.com/NexoEdu-V2-0/NexoEdu/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/NexoEdu-V2-0/NexoEdu/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-24-339933?logo=node.js&logoColor=white)
![NestJS](https://img.shields.io/badge/API-NestJS-E0234E?logo=nestjs&logoColor=white)
![React](https://img.shields.io/badge/web-React%20%2B%20Vite-61DAFB?logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/db-PostgreSQL-4169E1?logo=postgresql&logoColor=white)

> **Status:** early development (v2.0). The repository holds the app skeleton and the test environment; features land sprint by sprint until January 2027.

---

## Table of contents

- [About](#about)
- [Who it is for](#who-it-is-for)
- [Key features](#key-features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Repository structure](#repository-structure)
- [Getting started in 10 minutes](#getting-started-in-10-minutes)
- [Environment variables](#environment-variables)
- [Available scripts](#available-scripts)
- [API documentation](#api-documentation)
- [Environments and deployment](#environments-and-deployment)
- [Contributing](#contributing)
- [Documentation](#documentation)
- [Security and data protection](#security-and-data-protection)
- [Team](#team)
- [License](#license)

---

## About

NexoEdu connects schools with the city's education office (*Alcaldía*). Each school keeps the records of its students and graduates current, students update their own data through campaigns, and the office gets reliable, aggregated indicators across all schools.

Version 2.0 is a full rewrite of the first prototype. It keeps what worked in v1 and replaces the rest with a multi-tenant architecture, proper authentication, auditing, automated tests and a reproducible deployment. It is both the final delivery for the *Alcaldía* and the team's capstone project.

## Who it is for

| Role | What they do in NexoEdu |
|---|---|
| **Super admin** (education office) | Registers schools, runs city-wide campaigns and sees district-level indicators. |
| **School admin** | Preloads students, runs school campaigns, tracks graduates and sees the school's indicators. |
| **Student / graduate** | Activates the account, updates personal data, joins campaigns and gives consent. A parent or guardian gives consent from the account of a student under 18. |

There are no teacher or parent accounts. "Graduate" is a state of a student, not a separate role.

## Key features

- **One isolated space per school:** each school's data lives in its own PostgreSQL schema.
- **Account activation:** the school preloads its students and each one activates the account by email.
- **Bulk import:** individual form or a fixed Excel/CSV template, validated before saving, *all or nothing*: if any row has an error nothing is saved and the errors are shown per row.
- **Campaigns:** students see open campaigns, sign up and update their data; they get a confirmation email and campaign-specific information.
- **Graduates campaign:** a system campaign created for every school, visible only to 11th graders who are about to graduate, so the school can see who is still missing.
- **Digital consent** recorded and auditable, as required by Colombian data protection law (Ley 1581 de 2012).
- **Indicators:** by school, locality and neighborhood (with a map), campaign participation, graduate progress, graduate occupation and a data freshness traffic light.
- **Notifications** in the app and by email.
- **Audit log** of every relevant action.

## Architecture

NexoEdu is a **modular monolith with layers** and **schema-per-tenant multi-tenancy**:

- **One NestJS application** split into one module per domain (auth, tenants, students, campaigns, indicators, imports…).
- **Three layers inside each module:** `Controller` (HTTP, DTOs, validation) → `Service` (business rules) → `Repository` (data access with Prisma).
- **One PostgreSQL database** with a central `public` schema (users, roles, schools, memberships, audit) and one `tenant_<hex>` schema per school with the same structure.

```mermaid
flowchart LR
    U[Browser] --> W[Web<br/>React + Vite]
    W -->|/api| A[API<br/>NestJS]
    A --> C[(public<br/>users, roles,<br/>schools, audit)]
    A --> T1[(tenant_a1b2<br/>School A)]
    A --> T2[(tenant_c3d4<br/>School B)]
    subgraph PostgreSQL
        C
        T1
        T2
    end
```

On every request the API checks the token, resolves which school the user is working on from the central schema (the browser never sends a schema name) and uses a database client bound to that school's schema. Aggregated indicators are computed by a scheduled job and stored in `public`, so the office never queries every school live.

Read more in [docs/context/ARCHITECTURE.md](docs/context/ARCHITECTURE.md) and the [architecture decision records](docs/decisions/).

## Tech stack

| Layer | Technology |
|---|---|
| Web | [React](https://react.dev/) 19 + [Vite](https://vite.dev/) 8 (single-page app), React Router, TanStack Query, Vitest |
| API | [NestJS](https://nestjs.com/) 12, REST + OpenAPI (Swagger) |
| ORM and migrations | [Prisma](https://www.prisma.io/) 7 with `@prisma/adapter-pg` |
| Database | PostgreSQL 17 (standard, no vendor-specific features) |
| Auth | Short-lived JWT + rotating refresh token in an httpOnly cookie, Argon2id |
| Email | [Brevo](https://www.brevo.com/) HTTP API in the test environment, Mailpit locally |
| Monorepo | pnpm 10 workspaces |
| Language | TypeScript 6.0 on Node.js 24 |
| Containers | Docker and Docker Compose |
| CI/CD | GitHub Actions |

## Repository structure

```text
.
├── apps/
│   ├── api/                 # NestJS API
│   │   ├── prisma/          # Prisma schemas and migrations (core/ now, tenant/ in Sprint 1)
│   │   ├── src/             # Modules, config, health check, Swagger
│   │   ├── Dockerfile       # Runtime image + "migrator" target
│   │   └── .env.example
│   └── web/                 # React + Vite frontend
│       ├── src/             # Pages, routes and API helpers
│       ├── nginx/           # nginx config used by the Docker image
│       ├── vercel.json      # /api rewrite and SPA fallback on Vercel
│       ├── Dockerfile       # Static build served by nginx
│       └── .env.example
├── docs/
│   ├── context/             # Architecture, stack and technical debt
│   ├── decisions/           # Architecture decision records (ADRs)
│   └── deploy.md            # Test environment and portability guide
├── .github/                 # CI workflows, PR and issue templates, rulesets
├── docker-compose.yml       # Full stack locally (db, migrations, api, web)
├── render.yaml              # Render blueprint for the test API
└── pnpm-workspace.yaml
```

A shared `packages/shared` package (types and DTOs used by both apps) will be added when the first feature needs it.

## Getting started in 10 minutes

### Prerequisites

- [Node.js 24](https://nodejs.org/) (see `.nvmrc`)
- [pnpm](https://pnpm.io/) through Corepack: `corepack enable`
- [Docker](https://www.docker.com/) with Docker Compose

### Option A: everything in Docker

The quickest way to see the whole stack running, exactly as it would run on a server:

```bash
git clone https://github.com/NexoEdu-V2-0/NexoEdu.git
cd NexoEdu
docker compose up --build
```

| Service | URL |
|---|---|
| Web | http://localhost:3000 |
| API health check | http://localhost:3001/health |
| API docs (Swagger) | http://localhost:3001/docs |

### Option B: development mode (hot reload)

This is the day-to-day setup. Only the database runs in Docker; the API and the web run on your machine and reload when you save a file.

```bash
# 0. Clone the repo and enable pnpm (once per machine)
git clone https://github.com/NexoEdu-V2-0/NexoEdu.git
cd NexoEdu
corepack enable

# 1. Start PostgreSQL
docker compose up -d db

# 2. Create your local env files
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local

# 3. Install dependencies and apply migrations
pnpm install
pnpm --filter api db:migrate:core

# 4. Start API and web together
pnpm dev
```

Open http://localhost:3000. The web forwards `/api/...` to the API on port 3001.

Before you push, run the same checks as CI:

```bash
pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build
```

If `format:check` fails, `pnpm format` fixes the files for you.

### Troubleshooting

- **Port 5432 already in use:** another PostgreSQL is running. Stop it or change the port mapping in `docker-compose.yml`.
- **The API exits on start with a config error:** a required variable is missing. Compare your `.env` with `.env.example`.
- **Prisma client errors after pulling:** run `pnpm --filter api db:generate`.

### Common Windows issues

- **Use WSL2.** Docker Desktop needs the WSL2 backend. Cloning the repo inside the WSL file system (for example `~/code/NexoEdu`) instead of `C:\` makes installs and hot reload much faster.
- **Line endings.** The repo uses LF (`.gitattributes` enforces it). If Prettier or ESLint flag every line, run `git config --global core.autocrlf input` and clone again.
- **`corepack enable` fails with a permissions error.** Open the terminal as administrator once and run it again.
- **Port 3000, 3001 or 5432 already in use.** Find the process with `netstat -ano | findstr :3001` and stop it with `taskkill /PID <pid> /F`, or stop the other PostgreSQL service from *Services*.
- **Clone first, outside OneDrive.** Every command runs from the repo folder, so clone before anything else. Avoid folders synced by OneDrive (Desktop and Documents usually are): sync locks files in `node_modules` and breaks installs. If you have to use one, pause OneDrive sync while you work.
- **PowerShell 5 does not accept `&&`.** The commands in this README assume a Bash-like shell (Git Bash or WSL). In Windows PowerShell 5, chain commands with `;` or run them one by one. Leave `pnpm dev` for last, because it keeps running.
- **Docker Hub is blocked on your network.** You can use a PostgreSQL 17 installed on Windows instead of `docker compose up -d db`. Create the user and database from `.env.example` (`nexoedu` / `nexoedu`) or point the URLs to your own. That server already listens on port 5432, so do not start the Docker `db` at the same time.
- **You forgot the `postgres` password of a local install.** In `C:\Program Files\PostgreSQL\17\data\pg_hba.conf`, change `scram-sha-256` to `trust` on the `127.0.0.1/32` and `::1/128` lines, restart the `postgresql-x64-17` service, run `psql -U postgres -h localhost -c "ALTER USER postgres PASSWORD 'new-password';"`, then put `scram-sha-256` back and restart the service again. Never leave `trust` enabled.
- **Change both database URLs.** If you use another host, port, user or password, update `DATABASE_URL` **and** `DIRECT_URL` in `apps/api/.env`. The API uses the first one, but migrations use `DIRECT_URL`, so changing only one makes `db:migrate:core` fail.

## Environment variables

Real values never go into the repository. Each app documents its variables in its `.env.example`.

**API (`apps/api/.env`)**

| Variable | Required | Description |
|---|---|---|
| `PORT` | No | HTTP port. Default `3001`. |
| `DATABASE_URL` | Yes | Connection used by the running API. On Supabase, the *transaction pooler* (port 6543). |
| `DIRECT_URL` | For migrations | Connection used by `prisma migrate`. On Supabase, the *session pooler* (port 5432). Locally, same as `DATABASE_URL`. |
| `CORS_ORIGINS` | Yes | Comma-separated list of web origins allowed to call the API. |
| `SWAGGER_ENABLED` | No | `true` or `false`. If unset, Swagger is on in development and off when `NODE_ENV=production`. |
| `SWAGGER_USER` / `SWAGGER_PASSWORD` | In production-like environments | Basic auth credentials for `/docs`. With `NODE_ENV=production` and no credentials, Swagger stays off. |
| `NODE_ENV` | No | `development` or `production`. |

**Web (`apps/web/.env.local`)**

| Variable | Required | Description |
|---|---|---|
| `API_URL` | No (defaults to `http://localhost:3001`) | Where `/api` is forwarded. Used only by the Vite dev proxy and by nginx in the Docker image, never by the browser. On Vercel the target lives in `vercel.json`. |

New variables (JWT secrets, email provider, Redis) will be added here as the features that need them are merged.

## Available scripts

Run them from the repository root. Each one runs `pnpm -r`, which calls the script in every package that defines it, in dependency order.

| Command | What it does |
|---|---|
| `pnpm dev` | Starts API and web in watch mode. |
| `pnpm build` | Builds every app. |
| `pnpm lint` | Runs ESLint in every app. |
| `pnpm format` | Formats the code with Prettier. |
| `pnpm format:check` | Checks the format without changing files (CI runs this). |
| `pnpm typecheck` | Checks TypeScript types. |
| `pnpm test` | Runs the tests with Vitest: `*.spec.ts` in the API and shared, `*.test.ts(x)` in the web. |
| `pnpm --filter api db:migrate:core:dev` | Creates a new Core migration from changes in `prisma/core/schema.prisma` (local only). |
| `pnpm --filter api db:migrate:core` | Applies pending Core (`public` schema) migrations. |
| `pnpm --filter api db:generate` | Regenerates the Prisma client. |

## API documentation

The API publishes its OpenAPI documentation when `SWAGGER_ENABLED` allows it:

- `/docs`: interactive Swagger UI.
- `/docs-json`: raw OpenAPI specification.

It is open in development, protected with a username and password (`SWAGGER_USER` / `SWAGGER_PASSWORD`) in the test environment, and disabled in production.

## Environments and deployment

| Environment | Web | API | Database | Branch |
|---|---|---|---|---|
| Local | `localhost:3000` | `localhost:3001` | PostgreSQL in Docker | any |
| Test | Vercel | Render (Docker) | Supabase (PostgreSQL, plus Storage over S3) | `develop` |
| Production | *Alcaldía* servers | *Alcaldía* servers | *Alcaldía* PostgreSQL | `main` |

How the test environment deploys:

1. A push to `develop` deploys the web on Vercel, plus a preview URL for each pull request.
2. For API changes, GitHub Actions first runs `prisma migrate deploy` and then calls Render's deploy hook. The API never migrates on startup.

### External services

Every service the project depends on, with a link to its dashboard. Each dashboard asks you to sign in, and only team members invited to the project can see it. The links point to the general dashboard on purpose: never add project IDs, deploy hooks, connection strings, API keys or any other value that works without signing in.

| Service | What we use it for | Since | Dashboard |
|---|---|---|---|
| Vercel | Test web, plus a preview for each pull request | Sprint 0 | [vercel.com/dashboard](https://vercel.com/dashboard) |
| Render | Test API (Docker); Redis through Render Key Value | Sprint 0 (Redis from Sprint 2) | [dashboard.render.com](https://dashboard.render.com) |
| Supabase | Test database, used as plain PostgreSQL | Sprint 0 | [supabase.com/dashboard](https://supabase.com/dashboard) |
| Brevo | Email in the test environment | Sprint 2 | [app.brevo.com](https://app.brevo.com) |
| Supabase Storage (S3 protocol) | Campaign images in the test environment | Sprint 3 | [supabase.com/dashboard](https://supabase.com/dashboard) |
| GitHub | Code, CI, deploy workflow and the `pruebas` environment secrets | Sprint 0 | [Repository](https://github.com/NexoEdu-V2-0/NexoEdu) · [Actions](https://github.com/NexoEdu-V2-0/NexoEdu/actions) |
| Jira | Sprints and stories (project `NEXOEDU`) | Sprint 0 | [home.atlassian.com](https://home.atlassian.com) |
| OpenStreetMap | Map tiles for the indicators map (no account) | Sprint 4 | [Tile usage policy](https://operations.osmfoundation.org/policies/tiles/) |

Locally none of them are needed: PostgreSQL and Redis run in Docker and email is printed to the console (or sent to a local Mailpit if you run one). Where each variable and secret lives is in [docs/deploy.md](docs/deploy.md).

### Portability

Everything is built so it can move to the *Alcaldía* servers without code changes:

- Web and API ship as **Docker images** built from their own `Dockerfile`.
- All configuration comes from **environment variables**.
- The database is **standard PostgreSQL**: no Supabase Auth or Data API, no Vercel-only APIs. Supabase Storage is used only through the standard S3 protocol (ADR 0016).
- Data moves with `pg_dump` / `pg_restore`, and migrations run with the Prisma CLI from the `migrator` image.

Step-by-step setup for each service is in [docs/deploy.md](docs/deploy.md). The reasoning is in [ADR 0002](docs/decisions/0002-entorno-de-pruebas-portable.md).

## Contributing

We work in one-week sprints planned in Jira (project key `NEXOEDU`). In short:

1. Branch from an up-to-date `develop`: `feat/NNN-short-slug`, `fix/NNN-short-slug`, `docs/slug`, `chore/slug`.
2. Commit with [Conventional Commits](https://www.conventionalcommits.org/), in English:
   ```
   feat(api): add school provisioning endpoint [NEXOEDU-31]
   ```
3. Open a pull request against `develop` and fill in the template. The PR title follows the same format and CI checks it.
4. Merge needs one approval, green CI and resolved conversations. Only squash merges are allowed.

Code identifiers are in English; comments inside the code are in Spanish so the whole team can follow them.

Read the full guide in [CONTRIBUTING.md](CONTRIBUTING.md).

## Documentation

The internal guides below are written in Spanish, since they are working documents for the team.

| Document | What you will find |
|---|---|
| [CONTRIBUTING.md](CONTRIBUTING.md) | Branches, commits, pull requests, reviews and definition of done. |
| [docs/context/ARCHITECTURE.md](docs/context/ARCHITECTURE.md) | Architecture overview, request flow, modules and multi-tenancy. |
| [docs/context/STACK.md](docs/context/STACK.md) | Technologies and pinned versions. |
| [docs/context/DEBT.md](docs/context/DEBT.md) | Open decisions, risks and technical debt. |
| [docs/decisions/](docs/decisions/) | Architecture decision records (ADRs). |
| [docs/deploy.md](docs/deploy.md) | Test environment setup and migration to other servers. |

## Security and data protection

NexoEdu stores personal data of minors, so security is part of the definition of done. The project follows the OWASP Top 10:2025 and Colombia's Ley 1581 de 2012.

- Never commit secrets, `.env` files or real personal data. Use synthetic data in tests and fixtures.
- Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md), not in public issues.

## Team

| Name | Role |
|---|---|
| Habith | Scrum Master, data engineering and analytics |
| Jorge | Data engineering and analytics, backend support |
| Oscar | Data engineering and analytics, frontend support |
| José | Frontend |
| Daniel | Backend |

## License

To be defined with the *Alcaldía*. Until a license is added, all rights are reserved by the authors.
