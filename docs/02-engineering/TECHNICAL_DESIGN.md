# Technical Design Notes (MVP)

Aligned to Problem & Solution Blueprint v1 and PRD v1.0.

## Modules delivered

| Module | Responsibility |
| --- | --- |
| Auth | Register, login, refresh, logout, JWT + API key auth |
| Users | Profile and password change |
| Workspaces | Create workspace, list, invite members, RBAC |
| URLs | CRUD, aliases, expiration, passwords, tags, bulk, QR |
| Redirect | Public 302 redirect, password unlock, Redis cache |
| Analytics | Click events + daily aggregates via BullMQ |
| API Keys | Create (once), list metadata, revoke |
| Admin | Overview, disable user/link, audit logs, cleanup job |
| Health | Liveness and readiness |
| Audit | Immutable sensitive-action logging |

## Hot path

1. `GET /:alias`
2. Redis cache lookup
3. Fallback to PostgreSQL
4. Validate enabled / expiry / password
5. 302 redirect
6. Async analytics enqueue (non-blocking)

## Security controls

- Helmet
- ValidationPipe whitelist
- Throttler (global + stricter auth/password unlock)
- bcrypt passwords
- hashed API keys / refresh tokens
- RBAC via global roles + workspace roles
- Audit trail for sensitive actions
