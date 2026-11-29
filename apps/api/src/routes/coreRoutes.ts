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
  router.get("/projects/:projectId", controller.project);
  router.patch("/projects/:projectId", requireRole("OWNER", "PROJECT_MANAGER"), controller.updateProject);
  router.get("/members", requireRole("OWNER", "PROJECT_MANAGER"), controller.members);
  router.get("/teams", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER"), controller.teams);
  router.post("/teams", requireRole("OWNER", "PROJECT_MANAGER"), controller.createTeam);
  router.get("/teams/:teamId/members", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER"), controller.teamMembers);
  router.post("/teams/:teamId/members", requireRole("OWNER", "PROJECT_MANAGER"), controller.addTeamMember);
  router.delete("/teams/:teamId/members/:userId", requireRole("OWNER", "PROJECT_MANAGER"), controller.removeTeamMember);
  router.get("/invitations", requireRole("OWNER", "PROJECT_MANAGER"), controller.invitations);
  router.post("/invitations", requireRole("OWNER", "PROJECT_MANAGER"), controller.createInvitation);
  router.post("/invitations/:invitationId/accept", controller.acceptInvitation);
  router.post("/invitations/:invitationId/revoke", requireRole("OWNER", "PROJECT_MANAGER"), controller.revokeInvitation);
  router.get("/projects/:projectId/milestones", controller.milestones);
  router.post("/projects/:projectId/milestones", requireRole("OWNER", "PROJECT_MANAGER"), controller.createMilestone);
  router.patch("/projects/:projectId/milestones/:milestoneId", requireRole("OWNER", "PROJECT_MANAGER"), controller.updateMilestone);
  router.get("/projects/:projectId/tasks", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER"), controller.tasks);
  router.post("/projects/:projectId/tasks", requireRole("OWNER", "PROJECT_MANAGER"), controller.createTask);
  router.patch("/projects/:projectId/tasks/:taskId", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER"), controller.updateTask);
  router.get("/tasks/:taskId/comments", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER"), controller.comments);
  router.post("/tasks/:taskId/comments", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER"), controller.createComment);
  router.get("/activity", requireRole("OWNER", "PROJECT_MANAGER", "AUDITOR"), controller.activity);

  return router;
}
