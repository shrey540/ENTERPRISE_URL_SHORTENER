# Enterprise URL Shortener Platform

Production-oriented NestJS backend for secure URL shortening, workspaces, analytics, API keys, and admin governance.

## Spec sources

- [`docs/00-blueprint/Problem_Solution_Blueprint.md`](../docs/00-blueprint/Problem_Solution_Blueprint.md) — primary MVP blueprint
- [`docs/01-product/PRD.md`](../docs/01-product/PRD.md) — product requirements

## Stack

| Layer | Technology |
| --- | --- |
| API | NestJS + TypeScript |
| ORM | Prisma |
| DB | PostgreSQL |
| Cache / queues | Redis + BullMQ |
| Auth | JWT (access + refresh) + API keys |
| Docs | Swagger (`/docs`) |
| Security | Helmet, class-validator, throttling, bcrypt, audit logs |
| Logging | Pino |
| Deploy | Docker Compose |

## Architecture

Clean Architecture boundaries:

- **Presentation** — controllers, DTOs, Swagger
- **Application** — module services / use-cases
- **Domain** — business rules (alias policy, quotas, ownership)
- **Infrastructure** — Prisma, Redis, BullMQ

```
src/
  common/           guards, filters, decorators, utils
  config/           env configuration
  infrastructure/   prisma, redis
  modules/
    auth/
    users/
    workspaces/
    urls/
    redirect/
    analytics/
    api-keys/
    admin/
    audit/
    health/
```

## Quick start

### 1. Infrastructure (Postgres + Redis)

From the repository root:

```bash
docker compose up -d
```

This starts only PostgreSQL (`localhost:5432`) and Redis (`localhost:6379`). Credentials match `api/.env.example`.

If Docker is unavailable, provide managed PostgreSQL + Redis and set `api/.env` accordingly.

### 2. API (host)

```bash
cd api
cp .env.example .env
npm install
npm run start:dev
```

`npm run start:dev` applies pending Prisma migrations, then starts NestJS in watch mode.

- API: `http://localhost:3000/api/v1`
- Swagger: `http://localhost:3000/docs`
- Health: `http://localhost:3000/health`
- Redirect: `http://localhost:3000/{alias}`

### 3. Full stack via Compose (optional)

Runs the API container as well (profile `full`):

```bash
cp api/.env.example api/.env
docker compose --profile full up -d --build
```

### Environment variables

All variables are documented in [`api/.env.example`](api/.env.example). Keep Compose Postgres/Redis credentials and ports in sync with that file and `docker-compose.yml`.

## Core API flows

### Register / login

```http
POST /api/v1/auth/register
POST /api/v1/auth/login
```

### Create short URL

```http
POST /api/v1/urls
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "destinationUrl": "https://example.com/campaign",
  "alias": "launch-2026",
  "title": "Launch",
  "tags": ["campaign"]
}
```

### Redirect

```http
GET /launch-2026
```

### API key auth

```http
POST /api/v1/api-keys
Authorization: Bearer <accessToken>

GET /api/v1/urls
X-API-Key: <raw-key>
```

### Admin (SYSTEM_ADMIN role)

```http
GET /api/v1/admin/overview
POST /api/v1/admin/links/:id/disable
GET /api/v1/admin/audit-logs
```

Promote a user to admin in the database:

```sql
UPDATE users SET role = 'SYSTEM_ADMIN' WHERE email = 'you@example.com';
```

## MVP feature map

| Feature | Status |
| --- | --- |
| Auth (register/login/refresh/logout) | Done |
| User profile | Done |
| Workspaces + invites | Done |
| URL CRUD + custom aliases | Done |
| Expiration / enable-disable | Done |
| Password-protected links | Done |
| QR codes | Done |
| Bulk create | Done |
| Redis redirect cache | Done |
| Analytics + BullMQ ingestion | Done |
| API keys | Done |
| Rate limiting | Done |
| Audit logs | Done |
| Admin moderation | Done |
| Soft-delete cleanup job | Done |
| Health checks | Done |
| Swagger + Docker | Done |

## Testing

```bash
cd api
npm test
```

## Security notes

- Passwords and API keys are hashed (bcrypt / SHA-256)
- API key secrets are shown once
- Aliases are case-insensitive and reserved-list protected
- Soft-deleted aliases remain reserved for 30 days
- Redirect analytics are async and must not block redirects
- Secrets come from environment variables only

## License

MIT
