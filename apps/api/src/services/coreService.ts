import { CoreRepository } from "../repositories/coreRepository.js";
import { invitationSchema, milestoneSchema, paginationSchema, projectSchema, teamSchema, taskSchema, taskUpdateSchema, commentSchema } from "../validation/core.js";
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
  async teams(user: AuthUser) { return (await this.repository.listTeams(user.organizationId)).rows; }
  async createTeam(user: AuthUser, body: unknown) {
    const input = this.parse(teamSchema, body);
    const result = await this.repository.createTeam(user.organizationId, user.sub, input.name);
    return { status: 201, body: result.rows[0] };
  }
  async invitations(user: AuthUser) { return (await this.repository.listInvitations(user.organizationId)).rows; }
  async createInvitation(user: AuthUser, body: unknown) {
    const input = this.parse(invitationSchema, body);
    const result = await this.repository.createInvitation(user.organizationId, user.sub, input);
    return { status: 201, body: result.rows[0] };
  }
  async milestones(user: AuthUser, projectId: string) { return (await this.repository.listMilestones(user.organizationId, projectId)).rows; }
  async createMilestone(user: AuthUser, projectId: string, body: unknown) {
    const input = this.parse(milestoneSchema, body);
    const result = await this.repository.createMilestone(user.organizationId, projectId, input);
    return { status: 201, body: result.rows[0] };
  }
  async tasks(user: AuthUser, projectId: string) { return (await this.repository.tasks(user.organizationId, projectId)).rows; }
  async createTask(user: AuthUser, projectId: string, body: unknown) {
    const input = this.parse(taskSchema, body);
    const task = await this.repository.createTask(user.organizationId, projectId, input);
    if (!task) throw new ApiError(404, "NOT_FOUND", "Project not found");
    return { status: 201, body: task };
  }
  async updateTask(user: AuthUser, projectId: string, taskId: string, body: unknown) {
    const input = this.parse(taskUpdateSchema, body);
    const result = await this.repository.updateTask(user.organizationId, user.sub, projectId, taskId, input);
    if (result.kind === "not_found") throw new ApiError(404, "NOT_FOUND", "Task not found");
    if (result.kind === "conflict") throw new ApiError(409, "CONFLICT", "Task changed; refresh and retry", { current: result.current });
    return result.task;
  }
  async comments(user: AuthUser, taskId: string) { return (await this.repository.comments(user.organizationId, taskId)).rows; }
  async createComment(user: AuthUser, taskId: string, body: unknown) {
    const input = this.parse(commentSchema, body);
    const result = await this.repository.createComment(user.organizationId, user.sub, taskId, input.body);
    if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "Task not found");
    return { status: 201, body: result.rows[0] };
  }
  async activity(user: AuthUser, query: unknown) {
    const input = this.parse(paginationSchema, query);
    const result = await this.repository.activity(user.organizationId, input.page, input.limit);
    return { data: result.rows, pagination: { page: input.page, limit: input.limit } };
  }
}
