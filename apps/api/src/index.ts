import express from "express";
import cors from "cors";
import helmet from "helmet";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "./config/database.js";
import { requestContext } from "./middleware/request.js";
import type { RequestWithId } from "./middleware/request.js";
import { authenticate, type AuthRequest } from "./middleware/auth.js";
import { createCoreRouter } from "./routes/coreRoutes.js";

export const app = express();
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

app.get("/health", (_req, res) => res.json({ status: "ok", service: "worksphere-api" }));
app.get("/ready", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ready" });
  } catch {
    res.status(503).json({ status: "not_ready" });
  }
});

const loginSchema = z.object({
  email: z.string().trim().email().transform((email) => email.toLowerCase()),
  password: z.string().min(8),
});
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
    const access = jwt.sign(
      { sub: user.id, organizationId: user.organization_id, role: user.role },
      process.env.JWT_ACCESS_SECRET || "development-access-secret",
      { expiresIn: "15m" },
    );
    res.json({ accessToken: access, expiresIn: 900 });
  } catch {
    res.status(503).json({ error: { code: "SERVICE_UNAVAILABLE", message: "Authentication temporarily unavailable", requestId: req.requestId } });
  }
});

app.get("/api/v1/events/stream", authenticate, (req: AuthRequest, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
  res.write(`event: connected\ndata: ${JSON.stringify({ organizationId: req.user!.organizationId })}\n\n`);
  const interval = setInterval(() => res.write(`event: heartbeat\ndata: {}\n\n`), 15000);
  req.on("close", () => clearInterval(interval));
});

app.use("/api/v1", createCoreRouter());

app.use((err: unknown, req: RequestWithId, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred", requestId: req.requestId } });
});

if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT || 4000);
  app.listen(port, () => console.log(JSON.stringify({ event: "server_started", port })));
}
