import { Router } from "express";
import { CoreController } from "../controllers/coreController.js";
import { authenticate, requireRole } from "../middleware/auth.js";

export function createCoreRouter() {
  const router = Router();
  const controller = new CoreController();

  router.use(authenticate);

  router.get("/organizations/me", controller.organization);
  router.get("/projects", controller.projects);
  router.post("/projects", requireRole("OWNER", "PROJECT_MANAGER"), controller.createProject);
  router.get("/teams", controller.teams);
  router.post("/teams", requireRole("OWNER", "PROJECT_MANAGER"), controller.createTeam);
  router.get("/invitations", requireRole("OWNER", "PROJECT_MANAGER"), controller.invitations);
  router.post("/invitations", requireRole("OWNER", "PROJECT_MANAGER"), controller.createInvitation);
  router.get("/projects/:projectId/milestones", controller.milestones);
  router.post("/projects/:projectId/milestones", requireRole("OWNER", "PROJECT_MANAGER"), controller.createMilestone);
  router.get("/projects/:projectId/tasks", controller.tasks);
  router.post("/projects/:projectId/tasks", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER"), controller.createTask);
  router.patch("/projects/:projectId/tasks/:taskId", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER"), controller.updateTask);
  router.get("/tasks/:taskId/comments", controller.comments);
  router.post("/tasks/:taskId/comments", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER"), controller.createComment);
  router.get("/activity", requireRole("OWNER", "PROJECT_MANAGER", "AUDITOR"), controller.activity);

  return router;
}
