import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import type { RequestWithId } from "./request.js";

export type AuthUser = { sub: string; organizationId: string; role: "PLATFORM_ADMIN" | "OWNER" | "PROJECT_MANAGER" | "MEMBER" | "AUDITOR" };
export type AuthRequest = Request & { user?: AuthUser; requestId?: string };
const authUserSchema = z.object({
  sub: z.guid(),
  organizationId: z.guid(),
  role: z.enum(["PLATFORM_ADMIN", "OWNER", "PROJECT_MANAGER", "MEMBER", "AUDITOR"]),
});

export function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
  const authorization = req.headers.authorization;
  const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Access token required", requestId: req.requestId } });
  try {
    const verified = jwt.verify(token, process.env.JWT_ACCESS_SECRET || "development-access-secret");
    const parsed = authUserSchema.safeParse(verified);
    if (!parsed.success) {
      return res.status(401).json({ error: { code: "INVALID_TOKEN", message: "Access token is invalid or expired", requestId: req.requestId } });
    }
    req.user = parsed.data;
    next();
  } catch {
    res.status(401).json({ error: { code: "INVALID_TOKEN", message: "Access token is invalid or expired", requestId: req.requestId } });
  }
}

export function requireRole(...roles: AuthUser["role"][]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || (!roles.includes(req.user.role) && req.user.role !== "PLATFORM_ADMIN")) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Insufficient permissions", requestId: req.requestId } });
    }
    next();
  };
}
