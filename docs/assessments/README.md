# Assessment evidence guide

Assessment-specific setup and design details:

- [Assessment 01 - Frontend architecture](01-frontend.md)
- [Assessment 02 - Express core API](02-express-api.md)

Before submission, capture the following evidence for each assessment:

1. Run the automated test command and save the terminal/CI output.
2. Capture health/readiness responses and Swagger pages.
3. Capture one tenant-isolation request and one HTTP 409 stale-update response.
4. Export Postman collection and the OpenAPI spec.
5. Capture architecture diagrams and Docker service status.
6. Record a short demo including login, project creation, task update, and conflict handling.

## Incident drill

| Incident | Controlled exercise | Recovery |
|---|---|---|
| PostgreSQL latency | Add a database delay or stop PostgreSQL | `/ready` turns unhealthy; API returns 503; restore DB and verify backup |
| Redis outage | Stop Redis | Core API continues; queue operations report/return retryable failure |
| Duplicate jobs | Resubmit the same event | Unique event/job key prevents duplicate notification |
| Email failure | Return sandbox 5xx | Retry with exponential backoff; after limit move to dead letter |
| Stale task update | Submit expected version 1 twice | First 200, second 409 with latest task |
| Cross-tenant access | Change organization ID/task ID | 404 or 403; never return another tenant's row |
