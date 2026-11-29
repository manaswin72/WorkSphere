import { z } from "zod";

export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const invitationSchema = z.object({
  email: z.string().trim().email().transform((email) => email.toLowerCase()),
  role: z.enum(["OWNER", "PROJECT_MANAGER", "MEMBER", "AUDITOR"]),
});

export const teamSchema = z.object({ name: z.string().trim().min(2).max(120) });

export const projectSchema = z.object({
  name: z.string().trim().min(2).max(120),
  status: z.enum(["PLANNING", "ACTIVE", "COMPLETED", "ARCHIVED"]).default("PLANNING"),
});

export const milestoneSchema = z.object({
  name: z.string().trim().min(2).max(120),
  dueAt: z.iso.datetime().optional(),
});

export const taskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  status: z.enum(["TODO", "IN_PROGRESS", "DONE", "BLOCKED"]).default("TODO"),
  assigneeId: z.guid().optional(),
  dueAt: z.iso.datetime().optional(),
});

export const taskUpdateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  status: z.enum(["TODO", "IN_PROGRESS", "DONE", "BLOCKED"]).optional(),
  assigneeId: z.guid().nullable().optional(),
  dueAt: z.iso.datetime().nullable().optional(),
  version: z.number().int().positive(),
}).refine((value) => Object.entries(value).some(([key, field]) => key !== "version" && field !== undefined));

export const commentSchema = z.object({ body: z.string().trim().min(1).max(5000) });

export const idSchema = z.guid();

export const projectUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  status: z.enum(["PLANNING", "ACTIVE", "COMPLETED", "ARCHIVED"]).optional(),
}).refine((value) => Object.keys(value).length > 0);

export const teamMemberSchema = z.object({ userId: z.guid() });

export const milestoneUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  dueAt: z.iso.datetime().nullable().optional(),
  completed: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0);
