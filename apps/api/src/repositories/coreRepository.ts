import { pool } from "../config/database.js";

export class CoreRepository {
  organization(organizationId: string) {
    return pool.query("SELECT id,name,slug FROM organizations WHERE id=$1", [organizationId]);
  }

  async projects(organizationId: string, page: number, limit: number) {
    const offset = (page - 1) * limit;
    const [data, count] = await Promise.all([
      pool.query("SELECT id,name,status,updated_at FROM projects WHERE organization_id=$1 ORDER BY updated_at DESC LIMIT $2 OFFSET $3", [organizationId, limit, offset]),
      pool.query("SELECT COUNT(*)::int AS total FROM projects WHERE organization_id=$1", [organizationId]),
    ]);
    return { data: data.rows, pagination: { page, limit, total: count.rows[0].total } };
  }

  createProject(organizationId: string, actorId: string, input: { name: string; status: string }) {
    return pool.query("INSERT INTO projects (organization_id,name,status,created_by) VALUES ($1,$2,$3,$4) RETURNING *", [organizationId, input.name, input.status, actorId]);
  }

  listTeams(organizationId: string) {
    return pool.query("SELECT id,name,created_at FROM teams WHERE organization_id=$1 ORDER BY created_at DESC", [organizationId]);
  }

  createTeam(organizationId: string, actorId: string, name: string) {
    return pool.query("INSERT INTO teams (organization_id,name,created_by) VALUES ($1,$2,$3) RETURNING *", [organizationId, name, actorId]);
  }

  listInvitations(organizationId: string) {
    return pool.query("SELECT id,email,role,status,created_at FROM invitations WHERE organization_id=$1 ORDER BY created_at DESC", [organizationId]);
  }

  createInvitation(organizationId: string, actorId: string, input: { email: string; role: string }) {
    return pool.query("INSERT INTO invitations (organization_id,email,role,invited_by) VALUES ($1,$2,$3,$4) ON CONFLICT (organization_id,email) DO UPDATE SET role=EXCLUDED.role,status='PENDING' RETURNING *", [organizationId, input.email, input.role, actorId]);
  }

  listMilestones(organizationId: string, projectId: string) {
    return pool.query("SELECT id,name,due_at,completed_at,created_at FROM milestones WHERE organization_id=$1 AND project_id=$2 ORDER BY created_at DESC", [organizationId, projectId]);
  }

  createMilestone(organizationId: string, projectId: string, input: { name: string; dueAt?: string }) {
    return pool.query("INSERT INTO milestones (organization_id,project_id,name,due_at) VALUES ($1,$2,$3,$4) RETURNING *", [organizationId, projectId, input.name, input.dueAt || null]);
  }

  async tasks(organizationId: string, projectId: string) {
    return pool.query("SELECT id,title,status,assignee_id,due_at,version,updated_at FROM tasks WHERE organization_id=$1 AND project_id=$2 ORDER BY updated_at DESC", [organizationId, projectId]);
  }

  async createTask(organizationId: string, projectId: string, input: { title: string; status: string; assigneeId?: string; dueAt?: string }) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const project = await client.query("SELECT id FROM projects WHERE id=$1 AND organization_id=$2", [projectId, organizationId]);
      if (!project.rows[0]) { await client.query("ROLLBACK"); return null; }
      const task = await client.query("INSERT INTO tasks (organization_id,project_id,title,status,assignee_id,due_at) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *", [organizationId, projectId, input.title, input.status, input.assigneeId || null, input.dueAt || null]);
      await client.query("INSERT INTO activity_events (organization_id,entity_type,entity_id,action,payload) VALUES ($1,'task',$2,'created',$3)", [organizationId, task.rows[0].id, input]);
      await client.query("COMMIT");
      return task.rows[0];
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  }

  async updateTask(organizationId: string, actorId: string, projectId: string, taskId: string, input: { title?: string; status?: string; assigneeId?: string | null; dueAt?: string | null; version: number }) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const current = await client.query("SELECT t.* FROM tasks t JOIN projects p ON p.id=t.project_id WHERE t.id=$1 AND t.project_id=$2 AND t.organization_id=$3 AND p.organization_id=$3 FOR UPDATE", [taskId, projectId, organizationId]);
      if (!current.rows[0]) { await client.query("ROLLBACK"); return { kind: "not_found" as const }; }
      if (current.rows[0].version !== input.version) { await client.query("ROLLBACK"); return { kind: "conflict" as const, current: current.rows[0] }; }
      const updated = await client.query("UPDATE tasks SET title=COALESCE($1,title), status=COALESCE($2,status), assignee_id=CASE WHEN $3::boolean THEN $4 ELSE assignee_id END, due_at=CASE WHEN $5::boolean THEN $6 ELSE due_at END, version=version+1,updated_at=NOW() WHERE id=$7 AND organization_id=$8 RETURNING *", [input.title || null, input.status || null, input.assigneeId !== undefined, input.assigneeId ?? null, input.dueAt !== undefined, input.dueAt ?? null, taskId, organizationId]);
      await client.query("INSERT INTO activity_events (organization_id,actor_id,entity_type,entity_id,action,payload) VALUES ($1,$2,'task',$3,'updated',$4)", [organizationId, actorId, taskId, input]);
      await client.query("COMMIT");
      return { kind: "updated" as const, task: updated.rows[0] };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  }

  comments(organizationId: string, taskId: string) {
    return pool.query("SELECT c.id,c.body,c.created_at,u.name,u.email FROM comments c JOIN users u ON u.id=c.author_id WHERE c.organization_id=$1 AND c.task_id=$2 ORDER BY c.created_at ASC", [organizationId, taskId]);
  }

  createComment(organizationId: string, actorId: string, taskId: string, body: string) {
    return pool.query("WITH task AS (SELECT id FROM tasks WHERE id=$1 AND organization_id=$2) INSERT INTO comments (organization_id,task_id,author_id,body) SELECT $2,$1,$3,$4 FROM task RETURNING *", [taskId, organizationId, actorId, body]);
  }

  activity(organizationId: string, page: number, limit: number) {
    const offset = (page - 1) * limit;
    return pool.query("SELECT id,actor_id,entity_type,entity_id,action,payload,created_at FROM activity_events WHERE organization_id=$1 ORDER BY created_at DESC LIMIT $2 OFFSET $3", [organizationId, limit, offset]);
  }
}
