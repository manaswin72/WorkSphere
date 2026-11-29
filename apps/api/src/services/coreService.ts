import { CoreRepository } from "../repositories/coreRepository.js";
import {
  commentSchema,
  idSchema,
  invitationSchema,
  milestoneSchema,
  milestoneUpdateSchema,
  paginationSchema,
  projectSchema,
  projectUpdateSchema,
  teamMemberSchema,
  teamSchema,
  taskSchema,
  taskUpdateSchema,
} from "../validation/core.js";
import type { AuthUser } from "../middleware/auth.js";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public fields?: unknown) {
    super(message);
  }
}

export class CoreService {
  constructor(private repository = new CoreRepository()) {}

  private parse<T>(schema: { safeParse(value: unknown): { success: true; data: T } | { success: false; error: { flatten(): unknown } } }, value: unknown): T {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw new ApiError(400, "VALIDATION_ERROR", "Request data is invalid", parsed.error.flatten());
    return parsed.data;
  }

  private id(value: string) {
    return this.parse(idSchema, value);
  }

  organization(user: AuthUser) { return this.repository.organization(user.organizationId); }
  async projects(user: AuthUser, query: unknown) {
    const input = this.parse(paginationSchema, query);
    return this.repository.projects(user.organizationId, input.page, input.limit);
  }
  async createProject(user: AuthUser, body: unknown) {
    const input = this.parse(projectSchema, body);
    const result = await this.repository.createProject(user.organizationId, user.sub, input);
    return { status: 201, body: result.rows[0] };
  }
  async project(user: AuthUser, projectId: string) {
    const result = await this.repository.project(user.organizationId, this.id(projectId));
    if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "Project not found");
    return result.rows[0];
  }
  async updateProject(user: AuthUser, projectId: string, body: unknown) {
    const input = this.parse(projectUpdateSchema, body);
    const result = await this.repository.updateProject(user.organizationId, user.sub, this.id(projectId), input);
    if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "Project not found");
    return result.rows[0];
  }
  async members(user: AuthUser) { return (await this.repository.members(user.organizationId)).rows; }
  async teams(user: AuthUser) { return (await this.repository.listTeams(user.organizationId)).rows; }
  async createTeam(user: AuthUser, body: unknown) {
    const input = this.parse(teamSchema, body);
    const result = await this.repository.createTeam(user.organizationId, user.sub, input.name);
    return { status: 201, body: result.rows[0] };
  }
  async teamMembers(user: AuthUser, teamId: string) {
    return (await this.repository.teamMembers(user.organizationId, this.id(teamId))).rows;
  }
  async addTeamMember(user: AuthUser, teamId: string, body: unknown) {
    const input = this.parse(teamMemberSchema, body);
    const result = await this.repository.addTeamMember(user.organizationId, user.sub, this.id(teamId), input.userId);
    if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "Team or organization member not found");
    return { status: 201, body: result.rows[0] };
  }
  async removeTeamMember(user: AuthUser, teamId: string, userId: string) {
    const result = await this.repository.removeTeamMember(user.organizationId, user.sub, this.id(teamId), this.id(userId));
    if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "Team member not found");
    return result.rows[0];
  }
  async invitations(user: AuthUser) { return (await this.repository.listInvitations(user.organizationId)).rows; }
  async createInvitation(user: AuthUser, body: unknown) {
    const input = this.parse(invitationSchema, body);
    if (user.role === "PROJECT_MANAGER" && (input.role === "OWNER" || input.role === "AUDITOR")) {
      throw new ApiError(403, "FORBIDDEN", "Project managers cannot invite owners or auditors");
    }
    const result = await this.repository.createInvitation(user.organizationId, user.sub, input);
    return { status: 201, body: result.rows[0] };
  }
  async acceptInvitation(user: AuthUser, invitationId: string) {
    const result = await this.repository.acceptInvitation(user.sub, this.id(invitationId));
    if (!result) throw new ApiError(404, "NOT_FOUND", "Invitation not found or does not match your account");
    return { ...result, status: "ACCEPTED" };
  }
  async revokeInvitation(user: AuthUser, invitationId: string) {
    const result = await this.repository.revokeInvitation(user.organizationId, user.sub, this.id(invitationId));
    if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "Pending invitation not found");
    return result.rows[0];
  }
  async milestones(user: AuthUser, projectId: string) { return (await this.repository.listMilestones(user.organizationId, this.id(projectId))).rows; }
  async createMilestone(user: AuthUser, projectId: string, body: unknown) {
    const input = this.parse(milestoneSchema, body);
    const result = await this.repository.createMilestone(user.organizationId, user.sub, this.id(projectId), input);
    if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "Project not found");
    return { status: 201, body: result.rows[0] };
  }
  async updateMilestone(user: AuthUser, projectId: string, milestoneId: string, body: unknown) {
    const input = this.parse(milestoneUpdateSchema, body);
    const result = await this.repository.updateMilestone(user.organizationId, user.sub, this.id(projectId), this.id(milestoneId), input);
    if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "Milestone not found");
    return result.rows[0];
  }
  async tasks(user: AuthUser, projectId: string) {
    const assigneeId = user.role === "MEMBER" ? user.sub : undefined;
    return (await this.repository.tasks(user.organizationId, this.id(projectId), assigneeId)).rows;
  }
  async createTask(user: AuthUser, projectId: string, body: unknown) {
    const input = this.parse(taskSchema, body);
    const task = await this.repository.createTask(user.organizationId, user.sub, this.id(projectId), input);
    if (!task) throw new ApiError(404, "NOT_FOUND", "Project not found");
    if ("kind" in task && task.kind === "invalid_assignee") throw new ApiError(400, "INVALID_ASSIGNEE", "Assignee must belong to this organization");
    return { status: 201, body: task };
  }
  async updateTask(user: AuthUser, projectId: string, taskId: string, body: unknown) {
    const input = this.parse(taskUpdateSchema, body);
    if (user.role === "MEMBER" && (input.title !== undefined || input.assigneeId !== undefined || input.dueAt !== undefined)) {
      throw new ApiError(403, "FORBIDDEN", "Members can only update task status");
    }
    const result = await this.repository.updateTask(user.organizationId, user.sub, user.role, this.id(projectId), this.id(taskId), input);
    if (result.kind === "not_found") throw new ApiError(404, "NOT_FOUND", "Task not found");
    if (result.kind === "conflict") throw new ApiError(409, "CONFLICT", "Task changed; refresh and retry", { current: result.current });
    if (result.kind === "invalid_assignee") throw new ApiError(400, "INVALID_ASSIGNEE", "Assignee must belong to this organization");
    return result.task;
  }
  async comments(user: AuthUser, taskId: string) { return (await this.repository.comments(user.organizationId, this.id(taskId))).rows; }
  async createComment(user: AuthUser, taskId: string, body: unknown) {
    const input = this.parse(commentSchema, body);
    const result = await this.repository.createComment(user.organizationId, user.sub, this.id(taskId), input.body);
    if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "Task not found");
    return { status: 201, body: result.rows[0] };
  }
  async activity(user: AuthUser, query: unknown) {
    const input = this.parse(paginationSchema, query);
    const result = await this.repository.activity(user.organizationId, input.page, input.limit);
    return { data: result.rows, pagination: { page: input.page, limit: input.limit } };
  }
}
