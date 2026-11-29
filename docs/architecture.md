# Architecture

```mermaid
flowchart LR
  Browser --> Next[Next.js]
  Next -->|REST + JWT| API[Express API]
  API --> PG[(PostgreSQL)]
  API --> Redis[(Redis)]
  Redis --> Worker[BullMQ Worker]
  Worker --> Email[Email Sandbox]
  API --> Analytics[FastAPI Analytics]
  Analytics --> PG
```

PostgreSQL is the authoritative store for organizations, memberships, projects, tasks and activity. FastAPI receives analytics payloads and does not duplicate authoritative task data. Express enforces tenant scope and RBAC before every operation.
