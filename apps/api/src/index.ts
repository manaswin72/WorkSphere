import express from "express";
import cors from "cors";
import helmet from "helmet";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { createHash, createHmac, timingSafeEqual, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { Counter, Registry, collectDefaultMetrics } from "prom-client";
import { pool } from "./config/database.js";
import { requestContext } from "./middleware/request.js";
import type { RequestWithId } from "./middleware/request.js";
import { authenticate, requireRole, type AuthRequest } from "./middleware/auth.js";
import { createCoreRouter } from "./routes/coreRoutes.js";
import { enqueueNotification } from "./services/jobService.js";

export const app = express();
const metrics = new Registry();
collectDefaultMetrics({ register: metrics });
const httpRequests = new Counter({
  name: "worksphere_http_requests_total",
  help: "Total HTTP requests",
  labelNames: ["method", "path", "status"],
  registers: [metrics],
});
const allowedOrigins = (process.env.CORS_ORIGIN || "http://localhost:3000,http://localhost:3001")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
app.use(
  helmet(),
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error("Origin not allowed"));
    },
  }),
  express.json({ limit: "1mb" }),
  requestContext,
);

app.use((req, res, next) => {
  res.on("finish", () => {
    httpRequests.inc({ method: req.method, path: req.path, status: String(res.statusCode) });
  });
  next();
});

app.get("/health", (_req, res) => res.json({ status: "ok", service: "worksphere-api" }));
app.get("/ready", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ready" });
  } catch {
    res.status(503).json({ status: "not_ready" });
  }
});
app.get("/metrics", async (_req, res) => {
  res.set("Content-Type", metrics.contentType);
  res.send(await metrics.metrics());
});

const loginSchema = z.object({
  email: z.string().trim().email().transform((email) => email.toLowerCase()),
  password: z.string().min(8),
});

function hashRefreshToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function signAccessToken(user: { id: string; organization_id: string; role: string }) {
  return jwt.sign(
    { sub: user.id, organizationId: user.organization_id, role: user.role },
    process.env.JWT_ACCESS_SECRET || "development-access-secret",
    { expiresIn: "15m" },
  );
}

app.post("/api/v1/auth/login", async (req: RequestWithId, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: "VALIDATION_ERROR", fields: parsed.error.flatten().fieldErrors, requestId: req.requestId } });
  }
  try {
    const result = await pool.query(
      `SELECT u.id,u.password_hash,m.organization_id,m.role FROM users u
       JOIN memberships m ON m.user_id=u.id WHERE u.email=$1 LIMIT 1`,
      [parsed.data.email],
    );
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(parsed.data.password, user.password_hash))) {
      return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect", requestId: req.requestId } });
    }
    const accessToken = signAccessToken(user);
    const refreshToken = randomBytes(48).toString("base64url");
    await pool.query(
      "INSERT INTO refresh_tokens (user_id,organization_id,token_hash,expires_at) VALUES ($1,$2,$3,NOW() + INTERVAL '7 days')",
      [user.id, user.organization_id, hashRefreshToken(refreshToken)],
    );
    res.json({ accessToken, refreshToken, expiresIn: 900 });
  } catch {
    res.status(503).json({ error: { code: "SERVICE_UNAVAILABLE", message: "Authentication temporarily unavailable", requestId: req.requestId } });
  }
});

const refreshSchema = z.object({ refreshToken: z.string().min(32) });

app.post("/api/v1/auth/refresh", async (req: RequestWithId, res) => {
  const parsed = refreshSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: "VALIDATION_ERROR", fields: parsed.error.flatten().fieldErrors, requestId: req.requestId } });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query(
      `SELECT rt.id,rt.user_id,rt.organization_id,u.email,m.role
       FROM refresh_tokens rt
       JOIN users u ON u.id=rt.user_id
       JOIN memberships m ON m.user_id=u.id AND m.organization_id=rt.organization_id
       WHERE rt.token_hash=$1 AND rt.expires_at>NOW() AND rt.revoked_at IS NULL
       FOR UPDATE OF rt`,
      [hashRefreshToken(parsed.data.refreshToken)],
    );
    const current = existing.rows[0];
    if (!current) {
      await client.query("ROLLBACK");
      return res.status(401).json({ error: { code: "INVALID_REFRESH_TOKEN", message: "Refresh token is invalid or expired", requestId: req.requestId } });
    }
    const accessToken = signAccessToken({ id: current.user_id, organization_id: current.organization_id, role: current.role });
    const refreshToken = randomBytes(48).toString("base64url");
    const replacement = await client.query(
      "INSERT INTO refresh_tokens (user_id,organization_id,token_hash,expires_at) VALUES ($1,$2,$3,NOW() + INTERVAL '7 days') RETURNING id",
      [current.user_id, current.organization_id, hashRefreshToken(refreshToken)],
    );
    await client.query("UPDATE refresh_tokens SET revoked_at=NOW(),replaced_by=$1 WHERE id=$2", [replacement.rows[0].id, current.id]);
    await client.query("COMMIT");
    return res.json({ accessToken, refreshToken, expiresIn: 900 });
  } catch {
    await client.query("ROLLBACK");
    return res.status(503).json({ error: { code: "SERVICE_UNAVAILABLE", message: "Authentication temporarily unavailable", requestId: req.requestId } });
  } finally {
    client.release();
  }
});

app.post("/api/v1/auth/logout", async (req: RequestWithId, res) => {
  const parsed = refreshSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: "VALIDATION_ERROR", fields: parsed.error.flatten().fieldErrors, requestId: req.requestId } });
  }
  await pool.query("UPDATE refresh_tokens SET revoked_at=COALESCE(revoked_at,NOW()) WHERE token_hash=$1", [hashRefreshToken(parsed.data.refreshToken)]);
  res.status(204).send();
});

const webhookSchema = z.object({
  eventId: z.string().trim().min(1).max(255),
  payload: z.record(z.string(), z.unknown()).default({}),
});

app.post("/api/v1/integrations/webhook/sandbox", async (req: RequestWithId, res) => {
  const secret = process.env.INTEGRATION_WEBHOOK_SECRET || "local-webhook-secret";
  const signature = req.header("X-Webhook-Signature");
  if (!secret || !signature) return res.status(401).json({ error: { code: "INVALID_WEBHOOK_SIGNATURE", message: "Webhook signature is required", requestId: req.requestId } });
  const digest = createHmac("sha256", secret).update(JSON.stringify(req.body)).digest("hex");
  const actual = Buffer.from(signature, "utf8");
  const expected = Buffer.from(digest, "utf8");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return res.status(401).json({ error: { code: "INVALID_WEBHOOK_SIGNATURE", message: "Webhook signature is invalid", requestId: req.requestId } });
  }
  const parsed = webhookSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: "VALIDATION_ERROR", fields: parsed.error.flatten().fieldErrors, requestId: req.requestId } });
  }
  try {
    const result = await pool.query(
      `INSERT INTO integration_events (provider,external_event_id,payload,processed_at)
       VALUES ('sandbox',$1,$2,NOW())
       ON CONFLICT (provider,external_event_id) DO NOTHING
       RETURNING id`,
      [parsed.data.eventId, parsed.data.payload],
    );
    if (result.rows[0]) return res.status(202).json({ status: "accepted", eventId: parsed.data.eventId });
    return res.status(200).json({ status: "duplicate", eventId: parsed.data.eventId });
  } catch {
    return res.status(503).json({ error: { code: "SERVICE_UNAVAILABLE", message: "Integration service unavailable", requestId: req.requestId } });
  }
});

const sandboxEmailSchema = z.object({
  recipientEmail: z.string().trim().email(),
  subject: z.string().trim().min(1).max(200),
});

app.post("/api/v1/integrations/email/sandbox", authenticate, requireRole("OWNER", "PROJECT_MANAGER"), async (req: AuthRequest & RequestWithId, res) => {
  const parsed = sandboxEmailSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: "VALIDATION_ERROR", fields: parsed.error.flatten().fieldErrors, requestId: req.requestId } });
  }
  try {
    const eventId = randomUUID();
    const inserted = await pool.query(
      `INSERT INTO notification_deliveries (organization_id,event_id,recipient_email,subject)
       VALUES ($1,$2,$3,$4)
       RETURNING id,event_id`,
      [req.user!.organizationId, eventId, parsed.data.recipientEmail, parsed.data.subject],
    );
    const delivery = inserted.rows[0];
    await enqueueNotification({
      deliveryId: delivery.id,
      organizationId: req.user!.organizationId,
      eventId: delivery.event_id,
      recipientEmail: parsed.data.recipientEmail,
      subject: parsed.data.subject,
    });
    return res.status(202).json({ status: "queued", deliveryId: delivery.id });
  } catch {
    return res.status(503).json({ error: { code: "SERVICE_UNAVAILABLE", message: "Email service unavailable", requestId: req.requestId } });
  }
});

app.get("/api/v1/analytics/summary", authenticate, requireRole("OWNER", "PROJECT_MANAGER", "AUDITOR"), async (req: AuthRequest & RequestWithId, res) => {
  try {
    const tasks = await pool.query(
      `      SELECT id,status,assignee_id,due_at,NULL::double precision AS cycle_minutes
       FROM tasks
       WHERE organization_id=$1`,
      [req.user!.organizationId],
    );
    const response = await fetch(`${process.env.ANALYTICS_URL || "http://localhost:8000"}/api/v1/analytics`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Service-Token": process.env.ANALYTICS_SERVICE_TOKEN || "development-service-token",
      },
      body: JSON.stringify({ organization_id: req.user!.organizationId, tasks: tasks.rows }),
    });
    const payload = await response.text();
    if (!response.ok) throw new Error(payload);
    res.set("Content-Type", "application/json").send(payload);
  } catch {
    res.status(503).json({ error: { code: "ANALYTICS_UNAVAILABLE", message: "Analytics service temporarily unavailable", requestId: req.requestId } });
  }
});

app.get("/api/v1/events/stream", authenticate, (req: AuthRequest, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
  res.write(`event: connected\ndata: ${JSON.stringify({ organizationId: req.user!.organizationId })}\n\n`);
  let cursor = new Date(0);
  const interval = setInterval(async () => {
    try {
      const result = await pool.query(
        `SELECT id,entity_type,entity_id,action,payload,created_at
         FROM activity_events
         WHERE organization_id=$1 AND created_at>$2
         ORDER BY created_at ASC LIMIT 100`,
        [req.user!.organizationId, cursor],
      );
      for (const event of result.rows) {
        res.write(`event: activity\ndata: ${JSON.stringify(event)}\n\n`);
        cursor = new Date(event.created_at);
      }
    } catch {
      res.write(`event: heartbeat\ndata: {}\n\n`);
    }
  }, 5000);
  req.on("close", () => clearInterval(interval));
});

app.use("/api/v1", createCoreRouter());

app.use((err: unknown, req: RequestWithId, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred", requestId: req.requestId } });
});

let server: ReturnType<typeof app.listen> | undefined;

if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT || 4000);
  server = app.listen(port, () => console.log(JSON.stringify({ event: "server_started", port })));
}

async function shutdown(signal: string) {
  console.log(JSON.stringify({ event: "server_shutdown_started", signal }));
  await new Promise<void>((resolve) => {
    if (!server) return resolve();
    server.close(() => resolve());
  });
  await pool.end();
  process.exit(0);
}

process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));
