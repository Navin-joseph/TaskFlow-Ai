# TaskFlow AI

A modern SaaS productivity platform where users can create projects, manage tasks, track productivity, view analytics, and collaborate with team members — with AI-style smart productivity suggestions.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/taskflow run dev` — run the frontend (port 21998)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string
- Required env: `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `VITE_CLERK_PUBLISHABLE_KEY` — Clerk auth

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite + Tailwind CSS + ShadCN UI + Wouter + Recharts
- Backend: Express 5
- DB: PostgreSQL + Drizzle ORM
- Auth: Clerk (Replit-managed)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — OpenAPI spec (source of truth for all API contracts)
- `lib/db/src/schema/` — Database schema (projects, tasks, team, comments, activity)
- `artifacts/api-server/src/routes/` — Express route handlers (projects, tasks, team, comments, activity, analytics)
- `artifacts/taskflow/src/` — React frontend
- `lib/api-client-react/src/generated/` — Generated React Query hooks (do not edit)
- `lib/api-zod/src/generated/` — Generated Zod schemas (do not edit)

## Architecture decisions

- Contract-first API: OpenAPI spec gates codegen which gates frontend types. Never hand-write what codegen produces.
- Clerk proxy middleware on Express: `/api/__clerk` proxied to Clerk's API. Auth is cookie-based — no Authorization headers.
- Row-level data scoping by `userId` from `req.auth?.userId` — all project/task queries filter by userId.
- Analytics endpoints are server-computed SQL aggregates, not client-side computed — keeps the frontend thin.
- AI suggestions are rule-based SQL logic (overdue count, high-priority tasks, productivity %) returning structured suggestion objects.

## Product

TaskFlow AI includes:
- **Auth**: Clerk-powered sign-in/sign-up with branded appearance
- **Dashboard**: Stats cards + AI suggestion panel + recent activity feed
- **Projects**: Full CRUD with status, priority, due dates; task counts
- **Tasks**: Full CRUD across all projects or per-project; tags, priorities, search/filter, toggle completion
- **Analytics**: Recharts — productivity trend, task completion by status, project progress, weekly performance
- **Team**: Add/remove members with avatars, role assignment, comments section, activity timeline

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- After any OpenAPI spec change: always re-run `pnpm --filter @workspace/api-spec run codegen`
- After any DB schema change: run `pnpm --filter @workspace/db run push`
- `req.auth` TypeScript types come from `artifacts/api-server/src/types/clerk.d.ts`
- Clerk dev keys show a console warning about "development keys" — this is expected and not an error
- The Clerk proxy path is handled at the Express level, not Vite — don't add it to Vite proxy config

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
- See the `clerk-auth` skill for auth setup and customization guidance
