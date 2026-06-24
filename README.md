# NeuronCRM

AI-native, all-in-one revenue + customer platform. This repository contains the engineering foundation: a multi-tenant Fastify + Prisma API, a Vite + React + Tailwind web client, and shared packages (DB, UI, types, API client).

## Repository layout

```
neuroncrm/
├── apps/
│   ├── api/          # Fastify + TypeScript + Prisma backend
│   └── web/          # Vite + React + TypeScript + Tailwind + shadcn/ui
├── packages/
│   ├── db/           # Prisma schema, migrations, generated client, seed
│   ├── ui/           # Shared shadcn/ui-style components (Tailwind)
│   ├── types/        # Shared TypeScript types (workspace, user, deal, ...)
│   └── api-client/   # Typed fetch wrapper used by apps/web
├── docker-compose.yml
├── pnpm-workspace.yaml
└── .env.example
```

## Tech

- **Backend:** Node.js 20+ · Fastify 5 · TypeScript 5 · Prisma 6 · PostgreSQL 16 · argon2 · JWT (access + refresh)
- **Frontend:** Vite 5 · React 19 · TypeScript 5 · Tailwind 3 · shadcn/ui patterns · React Router 7 · Zustand · TanStack Query
- **Tooling:** pnpm workspaces · tsx · Vitest-ready

## Prerequisites

- Node.js 20+ (tested on 24.x)
- pnpm 11+ (`corepack enable && corepack prepare pnpm@11 --activate`)
- Docker (or a local PostgreSQL 16 instance)
- Git

## Quick start (from zero to running)

```bash
# 1. Install deps
pnpm install

# 2. Copy env vars
cp .env.example .env

# 3. Start Postgres
docker compose up -d postgres

# 4. Migrate + seed the database
pnpm db:migrate:dev   # creates a dev migration and applies it
pnpm db:seed          # inserts the demo workspace

# 5. Run the API + web in parallel
pnpm dev
```

- API: <http://localhost:4000>  ·  `GET /health` returns `{ status, db, version }`
- Web: <http://localhost:5173>

The seed creates a demo workspace with login:
- **Email:** `owner@demo.neuroncrm.local`
- **Password:** `demo1234`

## Common tasks

| Command                   | What it does                                                |
| ------------------------- | ----------------------------------------------------------- |
| `pnpm dev`                | Run API (`4000`) and web (`5173`) in parallel                |
| `pnpm build`              | Build all packages and apps                                 |
| `pnpm typecheck`          | TypeScript across the workspace                             |
| `pnpm db:generate`        | Regenerate the Prisma client                                |
| `pnpm db:migrate:dev`     | Create + apply a dev migration                              |
| `pnpm db:migrate`         | Apply pending migrations (deploy-style)                     |
| `pnpm db:reset`           | Drop + recreate the dev database, then re-apply migrations  |
| `pnpm db:seed`            | Insert the demo workspace + sample data                     |
| `pnpm db:studio`          | Open Prisma Studio                                          |

## Multi-tenancy

Every domain table has a `workspace_id` foreign key, indexed. The API uses a Prisma client extension that:

- auto-filters all reads by the caller's `workspace_id`
- auto-stamps `workspace_id` on every create

Cross-workspace access is rejected with HTTP 403. The `workspace_id` is read from the JWT on every authenticated request — clients cannot pick it.

## Auth

- `POST /auth/signup` — create a workspace + owner user, returns access + refresh tokens
- `POST /auth/login` — exchange email + password for tokens
- `POST /auth/refresh` — rotate the refresh token
- `POST /auth/forgot-password` — stub: prints the reset link to the server log
- `POST /auth/reset-password` — consume a reset token
- `GET  /auth/me` — current user + workspace

Tokens are returned in the response body. In production you should additionally set them as `httpOnly` cookies from a same-site frontend origin or use a `SameSite=Lax` cookie on the API origin. The `apps/web` client stores them in `localStorage` by default and attaches the access token to every request via the `api-client` package.

## Theming

The default brand palette is slate + indigo (configured in `apps/web/tailwind.config.ts`). To change brand colors, edit the CSS variables in `apps/web/src/index.css` (`--primary`, `--ring`, etc.) and the matching Tailwind theme keys. A `theme.json` comment block at the top of `apps/web/src/index.css` documents the design tokens for the design pass.

## What's NOT in this foundation

Per the task spec, the foundation is **only** the scaffolding. Subsequent tasks add the actual product features: contacts CRUD, deals, pipeline kanban, marketing, AI agents, etc. The schema already models the core domain objects so those features can land without migrations on the multi-tenant model.
