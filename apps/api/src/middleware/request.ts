import type { Request, Response, NextFunction } from "express";
import { randomUUID } from "node:crypto";

export function requestContext(req: Request, res: Response, next: NextFunction) {
  const requestId = String(req.headers["x-request-id"] || randomUUID());
  res.setHeader("x-request-id", requestId);
  (req as Request & { requestId: string }).requestId = requestId;
  next();
}
