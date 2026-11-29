# WorkSphere

WorkSphere is a multi-tenant project management and workflow platform for this 15-assessment capstone. The Express API owns business entities and authorization; PostgreSQL is the system of record; FastAPI owns analytics calculations; Redis/BullMQ provide optional queued work.

## Prerequisites

- Node.js 22+
- Python 3.12+
- PostgreSQL 16+
- Redis 7+ (optional for local API startup)
- Docker Desktop (recommended; Docker is optional on macOS if `docker` is unavailable)

## Quick start

```bash
cp .env.example .env
npm install
npm run dev --workspace=apps/api
npm run dev --workspace=apps/web
cd apps/analytics
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Create PostgreSQL database and run the migration:

```bash
createdb worksphere
psql "$DATABASE_URL" -f infra/migrations/001_initial.sql
psql "$DATABASE_URL" -f infra/seed.sql
```

Open http://localhost:3000, API http://localhost:4000, and analytics docs http://localhost:8000/docs.

## Docker setup

```bash
docker compose up --build
docker compose down
docker compose down -v # destructive: removes local database/Redis volumes
```

The migration runs automatically in a new PostgreSQL container.

## Tests

```bash
npm install
npm test --workspace=apps/api
npm run build --workspace=apps/api
npm run build --workspace=apps/web
PYTHONPATH=apps/analytics pytest apps/analytics/tests
```

## Assessment mapping

| Assessments | Implemented evidence |
|---|---|
| 01 Frontend | Responsive Next.js App Router dashboard, role-oriented navigation, accessible controls |
| 02 Express API | Versioned routes, auth, validation, separation in middleware/config/src |
| 03 PostgreSQL | Tenant-owned normalized migration, constraints, indexes, optimistic version |
| 04 Authentication | Short-lived JWT, password comparison, RBAC and server-side tenant checks |
| 05 Python processing | Streaming CSV processor with JSON/CSV reports and tests |
| 06 FastAPI | Service authentication, payload validation, health/readiness and analytics |
| 07 Jobs/realtime | Architecture hooks documented; Redis/BullMQ dependency prepared |
| 08 Integrations | Integration boundaries documented; sandbox services remain explicitly mocked |
| 09 Docker | Multi-stage Dockerfiles, Compose, health, volumes and internal network |
| 10 Git | CI-ready branches/PR workflow; commit meaningful increments |
| 11 CI/CD | GitHub Actions build/test workflow with manual deployment placeholders |
| 12 Testing | API and Python success/failure tests; Playwright and database suites to extend |
| 13 API docs | FastAPI Swagger automatic; Express OpenAPI to extend from routes |
| 14 Deployment | Deployment/runbook and health endpoints; live hosting depends on credentials |
| 15 Incidents | Capstone challenge and incident response drill checklist |

## Capstone concurrency design

Task updates use `SELECT ... FOR UPDATE` plus an integer `version`. A stale request receives HTTP 409 instead of overwriting. Every accepted change inserts an activity event in the same PostgreSQL transaction. Notifications must use a unique job key derived from `event_id` and delivery-table uniqueness, making retries idempotent.

## Deployment and operations

- Put TLS termination in a reverse proxy.
- Set strong `JWT_ACCESS_SECRET`, database and analytics secrets.
- Restrict PostgreSQL to the private network; take encrypted backups and test restore.
- Monitor `/health`, `/ready`, API logs, queue depth and database latency.
- Roll back by redeploying the previous immutable image and, for backward-compatible migrations, applying the inverse migration.

## Known limitations

This submission is a working engineering baseline. Email/object storage/payment providers are not real integrations; they require approved sandbox credentials. SSE, BullMQ workers, refresh-token storage, invitations, comments, and complete audit UI are implemented as the next incremental assessment work rather than falsely represented as production integrations.

## Assessment 01 frontend setup

The Next.js App Router frontend provides a signed-in application shell and role-aware navigation. Protected routes require a valid API-issued access token and server authorization remains authoritative.

1. Start PostgreSQL and apply `infra/migrations/001_initial.sql`.
2. Start the API and analytics services.
3. Start the frontend with `npm run dev --workspace=apps/web`.
4. Open `http://localhost:3000/login`.
5. Use `owner@worksphere.test` / `Password123!` for the seeded owner account.

Protected routes:

- `/dashboard` - workspace overview
- `/projects` - tenant projects and project creation
- `/tasks` - task view for owners, project managers, and members
- `/analytics` - delivery analytics link for owners, managers, and auditors
- `/audit` - audit area for platform administrators and auditors

Run frontend tests with `npm test --workspace=apps/web` and build with `npm run build --workspace=apps/web`.

## Assessment 02 core API

The versioned Express API uses a modular routes, controllers, services, repositories, validation, and middleware structure.

Apply migrations before startup:

```bash
psql "$DATABASE_URL" -f infra/migrations/001_initial.sql
psql "$DATABASE_URL" -f infra/migrations/002_core_api.sql
psql "$DATABASE_URL" -f infra/seed.sql
```

Main resources:

- `GET/POST /api/v1/organizations/me`
- `GET/POST /api/v1/projects`
- `GET/POST /api/v1/teams`
- `GET/POST /api/v1/invitations`
- `GET/POST /api/v1/projects/:projectId/milestones`
- `GET/POST /api/v1/projects/:projectId/tasks`
- `PATCH /api/v1/projects/:projectId/tasks/:taskId`
- `GET/POST /api/v1/tasks/:taskId/comments`
- `GET /api/v1/activity`

All tenant resources require a bearer token and filter against the organization in the verified JWT. Mutating resources enforce role middleware before database access. Requests use Zod validation and consistent request IDs/error envelopes. Run `npm test --workspace=apps/api` and `npm run build --workspace=apps/api`.
