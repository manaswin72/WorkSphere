import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { app } from "../src/index.js";

describe("WorkSphere API", () => {
  const token = jwt.sign(
    { sub: "11111111-1111-1111-1111-111111111111", organizationId: "22222222-2222-2222-2222-222222222222", role: "OWNER" },
    process.env.JWT_ACCESS_SECRET || "development-access-secret",
    { expiresIn: "5m" },
  );

  it("requires authentication for protected routes", async () => {
    const response = await request(app).get("/api/v1/projects");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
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
      { sub: "11111111-1111-1111-1111-111111111111", organizationId: "22222222-2222-2222-2222-222222222222", role: "MEMBER" },
      process.env.JWT_ACCESS_SECRET || "development-access-secret",
      { expiresIn: "5m" },
    );
    const response = await request(app)
      .post("/api/v1/teams")
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ name: "Platform Team" });
    expect(response.status).toBe(403);
  });
});
