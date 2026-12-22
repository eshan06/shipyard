# ⚓ Shipyard

[![CI](https://github.com/eshan06/shipyard/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/eshan06/shipyard/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/live%20demo-shipyard-6C5CE7)](https://shipyard-web-eight.vercel.app/)

**Preview environments manager for full-stack teams.**

**▶ [Try the live demo](https://shipyard-web-eight.vercel.app/)** — the real
dashboard, no signup or setup.

Every time a developer opens a pull request, Shipyard spins up a temporary, live
version of the app — deployed branch, seeded database, backend services,
protected secrets — and tears it down automatically when it is no longer needed.
Teammates click a preview link and test the *actual product change* in the
browser, not just read the diff.

Think Vercel preview deployments, but built for teams that need databases,
backend services, seeded data, and cleanup automation.

![Shipyard overview — every preview on a timeline, from its builds to its scheduled auto-stop](docs/media/overview.png)

## Features

- 🚀 **Automatic previews** — a live environment per PR, updated on every push
- 🗄️ **Full stack** — web + API + database + cache + workers, not just a frontend
- 🌱 **Seeded test data** — believable data in every preview via seed templates
- 🔐 **Protected secrets** — env vars encrypted at rest, injected just-in-time
- 🧹 **Cleanup automation** — auto-stop idle previews, destroy on PR close
- 📊 **Dashboard** — every preview on one timeline, plus live logs, costs,
  reviewers, and failed builds
- 💸 **Cost tracking** — per-preview usage rolled up to dollars, with budgets

## Try it

**→ <https://shipyard-web-eight.vercel.app/>**

The **interactive demo** is the real dashboard running against an in-memory
dataset — no API, database, or Docker behind it. Hit **Redeploy** on any preview
and watch the status walk `BUILDING → DEPLOYING → RUNNING` with logs streaming
in over simulated SSE, exactly as the live system behaves.

To run the same demo locally:

```bash
pnpm install
pnpm demo:build && pnpm demo:start   # → http://localhost:3100
```

See [`docs/DEMO.md`](./docs/DEMO.md) for how it works and how to deploy it.

## Screenshots

**Every preview environment across your projects** — one row per PR, with its
status and when it will auto-stop:

![Previews — every live preview environment across your projects](docs/media/previews.png)

**Preview detail** — services with health, live deployment logs streamed over
SSE, and one-click redeploy / stop / destroy:

![Preview detail — a redeploy in progress, with its log streaming in](docs/media/preview-detail.png)

**Deployments** — build-and-start runs with success rate, durations, and
failures that need triage:

![Deployments — build-and-start runs across all previews](docs/media/deployments.png)

**The `shipyard` CLI** (Go) — the same control plane from your terminal or CI,
authenticated with scoped API tokens:

![shipyard CLI — previews list and detail](docs/media/cli.png)

**Live log tailing** — `shipyard logs` follows a preview's deployment over the
same SSE stream the dashboard uses:

![shipyard logs — live SSE tail of a deployment](docs/media/cli-logs.png)

**The LLM review bot** (Python) — every PR webhook also enqueues an advisory
code review; findings are posted back to the PR as a comment:

![reviewbot — worker session and the PR comment it renders](docs/media/reviewbot.png)

## Engineering highlights

- **Polyglot monorepo** — a TypeScript core (Next.js 15, Fastify, BullMQ,
  Prisma; shared zod contracts + status state machines in `packages/core`,
  Turborepo + pnpm workspaces), a **Go** CLI speaking the same REST + SSE
  surface as the dashboard, and a **Python** LLM review service consuming the
  same job queue — the queue payload is a documented cross-language contract.
- **LLM code review on every PR** — the webhook that deploys a preview also
  enqueues an advisory review job: a Python worker fetches the diff, runs it
  through a pluggable LLM seam (Claude with JSON-schema structured outputs,
  local Ollama, or a deterministic mock), hardens the output (hallucinated
  files dropped, dedupe, caps, prompt-injection resistance), and posts
  findings back to the PR via the GitHub App.
- **Real-time pipeline** — deploy progress fans out worker → Redis pub/sub →
  SSE → dashboard; log streaming with backfill + live tail; compare-and-swap
  status transitions so concurrent deploys/teardowns can't corrupt state.
- **Hardened container orchestration** — the Docker driver runs untrusted PR
  code with resource limits (memory/CPU/pids), dropped capabilities,
  `no-new-privileges`, read-only rootfs, and per-preview network isolation,
  behind a Traefik reverse proxy for wildcard `<slug>.<domain>` routing.
- **Security** — AES-256-GCM encrypted secrets at rest, HMAC-verified webhooks,
  RBAC with team-scoped API tokens, strict CSP, rate limiting, session JWTs.
  See [`SECURITY.md`](./SECURITY.md).
- **Operations** — Prometheus `/metrics` on API + worker, health/readiness
  probes, structured logs, seeded demo data, idle-preview reaping, cost
  tracking, stuck-state reconciliation; Docker Compose + Kubernetes manifests
  and a release pipeline that builds + pushes images.
- **Tested** — 240+ tests across three languages (vitest, `go test`, pytest),
  including a real-database integration suite that runs in CI against
  migrated + seeded Postgres.
- **Measured** — load-tested against the production build:
  **~615 req/s sustained with p95 84 ms and zero errors** (100 concurrent
  users, single Node process on a laptop-class host); realistic 50-user
  browsing traffic sees p50 9 ms / p95 14 ms. Methodology + full numbers in
  [`tools/loadtest/RESULTS.md`](./tools/loadtest/RESULTS.md).

## Monorepo layout

```
apps/web        Next.js dashboard                                (TypeScript)
apps/api        Fastify control-plane API (REST + webhooks + SSE)(TypeScript)
apps/worker     BullMQ workers (deploy / cleanup / cost)         (TypeScript)
services/reviewbot  LLM PR reviews (Claude / Ollama / mock)      (Python)
cli/            `shipyard` terminal client (REST + SSE, tokens)  (Go)
tools/loadtest  Locust load scenarios + measured results         (Python)
packages/db     Prisma schema, client, migrations, seed
packages/core   Shared zod schemas, types, crypto, status machines
packages/deploy-engine  Docker orchestration for preview stacks
packages/config Shared tsconfig / eslint / prettier
infra/docker    Local + production Docker Compose
infra/k8s       Kubernetes manifests
docs/           Engineering, deployment, and operations docs
```

See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for the full design.

## Quickstart (local development)

### Prerequisites

- **Node 22** (the repo pins `pnpm@9` via Corepack)
- **pnpm 9** — `corepack enable && corepack prepare pnpm@9.15.9 --activate`
- **Docker** (for local Postgres + Redis)

### 1. Install & start infra

```bash
pnpm install
pnpm infra:up                   # postgres + redis via docker compose
```

### 2. Configure environment

```bash
cp .env.example .env
```

Then set three values in `.env`:

```bash
openssl rand -base64 32         # → SECRETS_ENCRYPTION_KEY (32-byte base64)
openssl rand -hex 32            # → SESSION_SECRET (≥ 32 chars)
```

…and set `GITHUB_WEBHOOK_SECRET` to any non-empty value (e.g.
`dev-webhook-secret`) — it is the shared HMAC secret for the webhook demo in
step 6. Keep the other dev-friendly defaults: `DEV_AUTH=true` (password-less
login) and `DEPLOY_DRIVER=mock` (simulated previews, no Docker daemon needed).
The `DATABASE_URL` / `REDIS_URL` defaults already match `pnpm infra:up` (they
use `127.0.0.1` rather than `localhost` on purpose — on Windows, `localhost`
resolves to IPv6 first and Prisma cannot reach the Docker-published port).

### 3. Migrate & seed the database

```bash
pnpm db:generate                # generate the Prisma client
pnpm db:migrate                 # apply migrations
pnpm db:seed                    # rich demo data (team, projects, PRs, previews…)
```

### 4. Run the apps

```bash
pnpm dev                        # web + api + worker together (turbo)
```

…or run them individually in separate terminals:

```bash
pnpm --filter @shipyard/api dev       # http://localhost:4000  (OpenAPI at /docs)
pnpm --filter @shipyard/worker dev
pnpm --filter @shipyard/web dev       # http://localhost:3000
```

Dashboard: <http://localhost:3000> · API: <http://localhost:4000> ·
API docs: <http://localhost:4000/docs>

### 5. Log in

With `DEV_AUTH=true`, log in as the seeded user **`alice@acme.dev`** via the
dashboard's dev-login (or `POST /api/v1/auth/dev-login` with
`{"email":"alice@acme.dev"}`).

### 6. Demo: PR → live preview

With the api + worker running, fire a signed GitHub `pull_request` webhook and
watch the worker drive a brand-new preview to `RUNNING` (mock driver). Use the
same value you put in `.env`:

```bash
GITHUB_WEBHOOK_SECRET=dev-webhook-secret node scripts/e2e-webhook.mjs
```

It dev-logs-in, POSTs a signed `opened` webhook, then polls the previews API
until the preview reports `RUNNING` with a URL. You'll see the same preview
appear (and stream logs) live in the dashboard.

## Health & API

- `GET /healthz` — liveness (api; the worker serves its own on `:9090`)
- `GET /readyz` — readiness; checks Postgres + Redis
- `GET /metrics` — Prometheus metrics (api + worker; keep internal-only)
- `GET /docs` — OpenAPI / Swagger UI (dev-only by default)

## Testing & checks

```bash
pnpm typecheck      # tsc --noEmit across the workspace
pnpm lint           # eslint / next lint
pnpm test           # vitest (unit + integration; needs postgres + redis up)
pnpm build          # turbo build of all packages/apps
```

CI runs all of these on every push/PR — see
[`.github/workflows/ci.yml`](./.github/workflows/ci.yml).

## Production

To build container images and deploy with Docker Compose or Kubernetes, see
[`docs/DEPLOYMENT.md`](./docs/DEPLOYMENT.md). For operating the running system
(health, scaling, backups, failure modes, secret rotation) see
[`docs/RUNBOOK.md`](./docs/RUNBOOK.md). Contributors: see
[`CONTRIBUTING.md`](./CONTRIBUTING.md).

## Status

Feature-complete and production-hardened. The full stack runs locally today
(mock mode out of the box; the real Docker deploy path is implemented, hardened,
and end-to-end verified). What remains before a real launch is provisioning —
a Docker host / cluster, GitHub App + OAuth credentials, domains + DNS, a
registry, and managed Postgres/Redis. See [`docs/GO_LIVE.md`](./docs/GO_LIVE.md)
for the prioritized go-live checklist and [`PROGRESS.md`](./PROGRESS.md) for the
build log.
