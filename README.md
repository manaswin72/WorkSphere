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
createdb worksphere
psql "$DATABASE_URL" -f infra/migrations/001_initial.sql
psql "$DATABASE_URL" -f infra/migrations/002_core_api.sql
psql "$DATABASE_URL" -f infra/migrations/003_assessment_workflows.sql
psql "$DATABASE_URL" -f infra/migrations/004_auth_and_integrations.sql
psql "$DATABASE_URL" -f infra/migrations/005_jobs_integrations.sql
psql "$DATABASE_URL" -f infra/seed.sql
```

Start the API and frontend in separate terminals:

```bash
npm run dev --workspace=apps/api
npm run dev --workspace=apps/web
```

Optionally start analytics in another terminal:

```bash
cd apps/analytics
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Open http://localhost:3000, API http://localhost:4000, and analytics docs http://localhost:8000/docs.

## Docker setup

```bash
docker compose up --build
docker compose down
docker compose down -v # destructive: removes local database/Redis volumes
```

Migrations and demo data run automatically on the first PostgreSQL container initialization. Existing named volumes are not re-seeded or migrated automatically.

## Tests

```bash
npm test
npm run build
PYTHONPATH=apps/analytics pytest apps/analytics/tests
```

The current assessment tests report 11 passing API tests and 5 passing frontend tests. The GitHub Actions workflow runs the workspace build and tests on pull requests and pushes to `main`.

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
| 12 Testing | API and frontend unit tests plus Python tests; database-backed suites to extend |
| 13 API docs | FastAPI Swagger automatic; Express core API OpenAPI contract in `docs/openapi.yaml` |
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

This submission is an assessment implementation, not a production deployment. Email/object storage/payment providers and BullMQ workers are not connected to external services. Access and refresh tokens use local browser/database storage for this learning environment; production HTTPS deployment should use appropriately secured HttpOnly cookie or hardened secret storage. Invitation acceptance is limited to authenticated users who already have a matching account.

## Assessment 01 frontend setup

The Next.js App Router frontend provides a signed-in application shell and role-aware navigation. Protected routes require a valid API-issued access token and server authorization remains authoritative.

1. Start PostgreSQL and apply migrations `001_initial.sql`, `002_core_api.sql`, `003_assessment_workflows.sql`, `004_auth_and_integrations.sql`, and `005_jobs_integrations.sql` in order.
2. Start the API and analytics services.
3. Start the frontend with `npm run dev --workspace=apps/web`.
4. Open `http://localhost:3000/login`.
5. Use one of the local demo accounts below. All demo accounts use `Password123!`.

| Role | Email |
|---|---|
| Platform administrator | `admin@worksphere.test` |
| Organization owner | `owner@worksphere.test` |
| Project manager | `manager@worksphere.test` |
| Member | `member@worksphere.test` |
| Auditor | `auditor@worksphere.test` |

These are local demonstration credentials only; never use them outside a development database.

Protected routes:

- `/dashboard` - workspace overview
- `/projects` - tenant projects and project creation
- `/tasks` - task view for owners, project managers, and members
- `/analytics` - delivery analytics link for owners, managers, and auditors
- `/teams` and `/invitations` - owner/project-manager organization administration
- `/audit` - tenant activity for owners, project managers, and auditors

Run frontend tests with `npm test --workspace=apps/web` and build with `npm run build --workspace=apps/web`. `npm test` at the repository root runs both the API and frontend suites.

## Assessment 02 core API

The versioned Express API uses a modular routes, controllers, services, repositories, validation, and middleware structure.

Apply migrations before startup:

```bash
psql "$DATABASE_URL" -f infra/migrations/001_initial.sql
psql "$DATABASE_URL" -f infra/migrations/002_core_api.sql
psql "$DATABASE_URL" -f infra/migrations/003_assessment_workflows.sql
psql "$DATABASE_URL" -f infra/migrations/004_auth_and_integrations.sql
psql "$DATABASE_URL" -f infra/migrations/005_jobs_integrations.sql
psql "$DATABASE_URL" -f infra/seed.sql
```

Main resources:

- `GET /api/v1/organizations/me`
- `GET/POST /api/v1/projects`, `GET/PATCH /api/v1/projects/:projectId`
- `GET /api/v1/members` for organization member selection
- `GET/POST /api/v1/teams`, `GET/POST /api/v1/teams/:teamId/members`, `DELETE /api/v1/teams/:teamId/members/:userId`
- `GET/POST /api/v1/invitations`, `POST /api/v1/invitations/:invitationId/accept`, `POST /api/v1/invitations/:invitationId/revoke`
- `GET/POST /api/v1/projects/:projectId/milestones`, `PATCH /api/v1/projects/:projectId/milestones/:milestoneId`
- `GET/POST /api/v1/projects/:projectId/tasks`, `PATCH /api/v1/projects/:projectId/tasks/:taskId`
- `GET/POST /api/v1/tasks/:taskId/comments`
- `GET /api/v1/activity`

All tenant resources require a bearer token and filter against the organization in the verified JWT. Mutating resources enforce role middleware before database access. Requests use Zod validation and consistent request IDs/error envelopes. Run `npm test --workspace=apps/api` and `npm run build --workspace=apps/api`.

Invitation acceptance is available to an authenticated existing user whose account email matches the pending invitation. Email delivery and first-time account registration are outside this assessment implementation. Task updates use optimistic versions; member-role requests can only update the status of their own assigned tasks.

Assessment-specific design notes and demonstration steps:

- [Assessment 01 - Frontend architecture](docs/assessments/01-frontend.md)
- [Assessment 02 - Express core API](docs/assessments/02-express-api.md)
- [OpenAPI contract](docs/openapi.yaml)
