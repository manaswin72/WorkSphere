import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

export type AuthUser = { sub: string; organizationId: string; role: "PLATFORM_ADMIN" | "OWNER" | "PROJECT_MANAGER" | "MEMBER" | "AUDITOR" };
export type AuthRequest = Request & { user?: AuthUser };

export function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer /, "");
  if (!token) return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Access token required", requestId: req.headers["x-request-id"] } });
  try {
    req.user = jwt.verify(token, process.env.JWT_ACCESS_SECRET || "development-access-secret") as AuthUser;
    next();
  } catch {
    res.status(401).json({ error: { code: "INVALID_TOKEN", message: "Access token is invalid or expired", requestId: req.headers["x-request-id"] } });
  }
}

export function requireRole(...roles: AuthUser["role"][]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || (!roles.includes(req.user.role) && req.user.role !== "PLATFORM_ADMIN")) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Insufficient permissions", requestId: req.headers["x-request-id"] } });
    }
    next();
  };
}
