# Assessment 02 - Node.js/Express core API

## Run and demonstrate

1. Configure PostgreSQL through `DATABASE_URL`.
2. Apply migrations `001_initial.sql`, `002_core_api.sql`, and `003_assessment_workflows.sql` in order, followed by `infra/seed.sql`.
3. Start the API with `npm run dev --workspace=apps/api`.
4. Use the seeded owner account to sign in through `POST /api/v1/auth/login`; send its bearer token to protected `/api/v1` routes.
5. Import `docs/openapi.yaml` into an OpenAPI-compatible API client and try projects, teams, invitations, milestones, tasks, comments, and activity.

## Layering and behavior

- `routes` defines the versioned URL and role requirements.
- `middleware` verifies access-token claims, assigns a request ID, and performs role checks.
- `validation` uses Zod for body, query, and resource ID validation.
- `controllers` map service results and known failures to HTTP responses.
- `services` enforce business rules and translate not-found, conflict, and invalid-input outcomes.
- `repositories` contain parameterized PostgreSQL statements and transaction boundaries.

Organization IDs come from the verified token, never from request bodies. Composite database constraints and tenant-scoped SQL prevent cross-organization team, project, task, milestone, and comment relationships. Task writes use a transaction and optimistic version value; a stale version returns HTTP 409. Activity records for supported writes are committed with their resource changes.

Invitation creation records a pending invitation; acceptance requires an authenticated existing account with a matching email. This implementation does not send email or register a new account. API failures return safe error envelopes with request IDs. Common database constraint failures map to useful 4xx responses; unexpected service failures return a generic 503 without leaking database details.

## Authorization summary

| Resource/action | Owner | Project manager | Member | Auditor |
|---|---:|---:|---:|---:|
| Read tenant organization/projects/tasks | Yes | Yes | Yes (own assigned tasks) | Projects only |
| Create/update projects, teams, milestones | Yes | Yes | No | No |
| Manage invitations and team membership | Yes | Yes, restricted invite roles | No | No |
| Update tasks | Yes | Yes | Own task status only | No |
| Comment on tasks | Yes | Yes | Yes | No |
| Read activity | Yes | Yes | No | Yes |

## Verification

Run `npm test --workspace=apps/api` and `npm run build --workspace=apps/api`. The API suite currently passes 11 tests covering unauthenticated access, invalid payloads and IDs, role denial, successful tenant-bound project creation, cross-tenant milestone rejection, and a safe database-failure response. A live PostgreSQL smoke run also exercised project, milestone, task, stale-update (409), comment, team-membership, invitation acceptance, and activity workflows.

The OpenAPI contract is in `docs/openapi.yaml`. CI runs the workspace build and test commands on pushes to `main` and pull requests. A GitHub Actions result becomes available after these changes are committed and pushed to the project repository.
