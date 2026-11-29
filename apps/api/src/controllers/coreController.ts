import type { Response } from "express";
import type { AuthRequest } from "../middleware/auth.js";
import { ApiError, CoreService } from "../services/coreService.js";

export class CoreController {
  constructor(private service = new CoreService()) {}

  private param(req: AuthRequest, name: string) {
    const value = req.params[name];
    return Array.isArray(value) ? value[0] : value;
  }

  private run(req: AuthRequest, res: Response, operation: () => Promise<unknown>) {
    operation().then((value) => {
      if (value && typeof value === "object" && "status" in value && "body" in value) {
        const response = value as { status: number; body: unknown };
        res.status(response.status).json(response.body);
      } else {
        res.json(value);
      }
    }).catch((error: unknown) => {
      if (error instanceof ApiError) {
        res.status(error.status).json({ error: { code: error.code, message: error.message, fields: error.fields, requestId: req.headers["x-request-id"] } });
        return;
      }
      console.error(error);
      res.status(503).json({ error: { code: "SERVICE_UNAVAILABLE", message: "Service temporarily unavailable", requestId: req.headers["x-request-id"] } });
    });
  }

  organization = (req: AuthRequest, res: Response) => this.run(req, res, async () => (await this.service.organization(req.user!)).rows[0] || null);
  projects = (req: AuthRequest, res: Response) => this.run(req, res, () => this.service.projects(req.user!, req.query));
  createProject = (req: AuthRequest, res: Response) => this.run(req, res, () => this.service.createProject(req.user!, req.body));
  teams = (req: AuthRequest, res: Response) => this.run(req, res, () => this.service.teams(req.user!));
  createTeam = (req: AuthRequest, res: Response) => this.run(req, res, () => this.service.createTeam(req.user!, req.body));
  invitations = (req: AuthRequest, res: Response) => this.run(req, res, () => this.service.invitations(req.user!));
  createInvitation = (req: AuthRequest, res: Response) => this.run(req, res, () => this.service.createInvitation(req.user!, req.body));
  milestones = (req: AuthRequest, res: Response) => this.run(req, res, () => this.service.milestones(req.user!, this.param(req, "projectId")));
  createMilestone = (req: AuthRequest, res: Response) => this.run(req, res, () => this.service.createMilestone(req.user!, this.param(req, "projectId"), req.body));
  tasks = (req: AuthRequest, res: Response) => this.run(req, res, () => this.service.tasks(req.user!, this.param(req, "projectId")));
  createTask = (req: AuthRequest, res: Response) => this.run(req, res, () => this.service.createTask(req.user!, this.param(req, "projectId"), req.body));
  updateTask = (req: AuthRequest, res: Response) => this.run(req, res, () => this.service.updateTask(req.user!, this.param(req, "projectId"), this.param(req, "taskId"), req.body));
  comments = (req: AuthRequest, res: Response) => this.run(req, res, () => this.service.comments(req.user!, this.param(req, "taskId")));
  createComment = (req: AuthRequest, res: Response) => this.run(req, res, () => this.service.createComment(req.user!, this.param(req, "taskId"), req.body));
  activity = (req: AuthRequest, res: Response) => this.run(req, res, () => this.service.activity(req.user!, req.query));
}
