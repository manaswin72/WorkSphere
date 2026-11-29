import { afterEach, describe, it, expect, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createHmac } from "node:crypto";
import { app } from "../src/index.js";
import { pool } from "../src/config/database.js";

describe("WorkSphere API", () => {
  const userId = "11111111-1111-4111-8111-111111111111";
  const organizationId = "22222222-2222-4222-8222-222222222222";
  const token = jwt.sign(
    { sub: userId, organizationId, role: "OWNER" },
    process.env.JWT_ACCESS_SECRET || "development-access-secret",
    { expiresIn: "5m" },
  );

  afterEach(() => vi.restoreAllMocks());

  it("requires authentication for protected routes", async () => {
    const response = await request(app).get("/api/v1/projects");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
    expect(response.body.error.requestId).toBe(response.headers["x-request-id"]);
  });

  it("rejects invalid project input", async () => {
    const response = await request(app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "" });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("exposes readiness and health endpoints", async () => {
    expect((await request(app).get("/health")).status).toBe(200);
  });

  it("exposes Prometheus metrics", async () => {
    const response = await request(app).get("/metrics");
    expect(response.status).toBe(200);
    expect(response.text).toContain("worksphere_http_requests_total");
  });

  it("accepts a valid signed sandbox webhook and rejects replayed events", async () => {
    const secret = "test-webhook-secret";
    process.env.INTEGRATION_WEBHOOK_SECRET = secret;
    const body = { eventId: "sandbox-event-1", payload: { source: "test" } };
    const signature = createHmac("sha256", secret).update(JSON.stringify(body)).digest("hex");
    vi.spyOn(pool, "query")
      .mockResolvedValueOnce({ rows: [{ id: "11111111-1111-4111-8111-111111111111" }] } as never)
      .mockResolvedValueOnce({ rows: [] } as never);

    const first = await request(app)
      .post("/api/v1/integrations/webhook/sandbox")
      .set("X-Webhook-Signature", signature)
      .send(body);
    const replay = await request(app)
      .post("/api/v1/integrations/webhook/sandbox")
      .set("X-Webhook-Signature", signature)
      .send(body);

    expect(first.status).toBe(202);
    expect(replay.status).toBe(200);
    expect(replay.body.status).toBe("duplicate");
  });

  it("rejects invalid invitation input", async () => {
    const response = await request(app)
      .post("/api/v1/invitations")
      .set("Authorization", `Bearer ${token}`)
      .send({ email: "not-an-email", role: "UNKNOWN" });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects unauthorized role changes to protected collections", async () => {
    const memberToken = jwt.sign(
      { sub: userId, organizationId, role: "MEMBER" },
      process.env.JWT_ACCESS_SECRET || "development-access-secret",
      { expiresIn: "5m" },
    );
    const response = await request(app)
      .post("/api/v1/teams")
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ name: "Platform Team" });
    expect(response.status).toBe(403);
  });

  it("creates a project for the authenticated organization", async () => {
    const project = { id: "33333333-3333-4333-8333-333333333333", organization_id: organizationId, name: "Launch", status: "PLANNING" };
    const query = vi.spyOn(pool, "query").mockResolvedValue({ rows: [project] } as never);

    const response = await request(app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Launch" });

    expect(response.status).toBe(201);
    expect(response.body.name).toBe("Launch");
    expect(query.mock.calls[0][1]).toEqual([organizationId, "Launch", "PLANNING", userId]);
  });

  it("rejects malformed resource identifiers before reaching the database", async () => {
    const query = vi.spyOn(pool, "query");
    const response = await request(app)
      .get("/api/v1/projects/not-a-uuid")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(query).not.toHaveBeenCalled();
  });

  it("prevents creating a milestone for a project outside the tenant", async () => {
    const query = vi.spyOn(pool, "query").mockResolvedValue({ rows: [] } as never);
    const response = await request(app)
      .post("/api/v1/projects/33333333-3333-4333-8333-333333333333/milestones")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "External project milestone" });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
    expect(query.mock.calls[0][1]?.[0]).toBe(organizationId);
  });

  it("returns a safe service error when the database fails", async () => {
    vi.spyOn(pool, "query").mockRejectedValue(new Error("database credentials must not leak"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await request(app)
      .get("/api/v1/projects")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(JSON.stringify(response.body)).not.toContain("credentials");
  });

  it("prevents project managers from assigning owner or auditor roles", async () => {
    const managerToken = jwt.sign(
      { sub: userId, organizationId, role: "PROJECT_MANAGER" },
      process.env.JWT_ACCESS_SECRET || "development-access-secret",
      { expiresIn: "5m" },
    );
    const query = vi.spyOn(pool, "query");
    const response = await request(app)
      .post("/api/v1/invitations")
      .set("Authorization", `Bearer ${managerToken}`)
      .send({ email: "new-member@example.com", role: "OWNER" });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
    expect(query).not.toHaveBeenCalled();
  });

  it("limits member task edits to status changes on their own work", async () => {
    const memberToken = jwt.sign(
      { sub: userId, organizationId, role: "MEMBER" },
      process.env.JWT_ACCESS_SECRET || "development-access-secret",
      { expiresIn: "5m" },
    );
    const query = vi.spyOn(pool, "query");
    const response = await request(app)
      .patch("/api/v1/projects/33333333-3333-4333-8333-333333333333/tasks/44444444-4444-4444-8444-444444444444")
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ title: "Not allowed", version: 1 });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
    expect(query).not.toHaveBeenCalled();
  });
});
