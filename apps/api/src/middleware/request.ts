import type { Request, Response, NextFunction } from "express";
import { randomUUID } from "node:crypto";

export type RequestWithId = Request & { requestId?: string };

export function requestContext(req: Request, res: Response, next: NextFunction) {
  const suppliedId = req.headers["x-request-id"];
  const candidate = typeof suppliedId === "string" ? suppliedId : "";
  const requestId = /^[a-zA-Z0-9._-]{1,100}$/.test(candidate) ? candidate : randomUUID();
  res.setHeader("x-request-id", requestId);
  (req as RequestWithId).requestId = requestId;
  next();
}
