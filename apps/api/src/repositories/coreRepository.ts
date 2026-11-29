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
    return pool.query(
      `WITH created AS (
         INSERT INTO projects (organization_id,name,status,created_by) VALUES ($1,$2,$3,$4) RETURNING *
       ), event AS (
         INSERT INTO activity_events (organization_id,actor_id,entity_type,entity_id,action,payload)
         SELECT organization_id,$4,'project',id,'created',jsonb_build_object('name',name) FROM created
       )
       SELECT * FROM created`,
      [organizationId, input.name, input.status, actorId],
    );
  }

  project(organizationId: string, projectId: string) {
    return pool.query(
      "SELECT id,name,status,created_at,updated_at FROM projects WHERE id=$1 AND organization_id=$2",
      [projectId, organizationId],
    );
  }

  updateProject(organizationId: string, actorId: string, projectId: string, input: { name?: string; status?: string }) {
    return pool.query(
      `WITH updated AS (
         UPDATE projects SET name=COALESCE($1,name),status=COALESCE($2,status),updated_at=NOW()
         WHERE id=$3 AND organization_id=$4 RETURNING *
       ), event AS (
         INSERT INTO activity_events (organization_id,actor_id,entity_type,entity_id,action,payload)
         SELECT organization_id,$5,'project',id,'updated',jsonb_build_object('name',name,'status',status) FROM updated
       )
       SELECT * FROM updated`,
      [input.name ?? null, input.status ?? null, projectId, organizationId, actorId],
    );
  }

  members(organizationId: string) {
    return pool.query(
      `SELECT u.id,u.name,u.email,m.role
       FROM memberships m JOIN users u ON u.id=m.user_id
       WHERE m.organization_id=$1 ORDER BY u.name`,
      [organizationId],
    );
  }

  listTeams(organizationId: string) {
    return pool.query("SELECT id,name,created_at FROM teams WHERE organization_id=$1 ORDER BY created_at DESC", [organizationId]);
  }

  createTeam(organizationId: string, actorId: string, name: string) {
    return pool.query(
      `WITH created AS (
         INSERT INTO teams (organization_id,name,created_by) VALUES ($1,$2,$3) RETURNING *
       ), event AS (
         INSERT INTO activity_events (organization_id,actor_id,entity_type,entity_id,action,payload)
         SELECT organization_id,$3,'team',id,'created',jsonb_build_object('name',name) FROM created
       )
       SELECT * FROM created`,
      [organizationId, name, actorId],
    );
  }

  teamMembers(organizationId: string, teamId: string) {
    return pool.query(
      `SELECT u.id,u.name,u.email,tm.created_at AS joined_at
       FROM team_members tm JOIN teams t ON t.id=tm.team_id
       JOIN users u ON u.id=tm.user_id
       WHERE tm.organization_id=$1 AND t.organization_id=$1 AND tm.team_id=$2
       ORDER BY u.name`,
      [organizationId, teamId],
    );
  }

  addTeamMember(organizationId: string, actorId: string, teamId: string, userId: string) {
    return pool.query(
      `WITH added AS (
         INSERT INTO team_members (team_id,user_id,organization_id)
         SELECT t.id,m.user_id,t.organization_id FROM teams t
         JOIN memberships m ON m.organization_id=t.organization_id AND m.user_id=$4
         WHERE t.id=$2 AND t.organization_id=$1
         ON CONFLICT (team_id,user_id) DO UPDATE SET organization_id=EXCLUDED.organization_id
         RETURNING team_id,user_id,organization_id,created_at
       ), event AS (
         INSERT INTO activity_events (organization_id,actor_id,entity_type,entity_id,action,payload)
         SELECT organization_id,$3,'team_member',user_id,'added',jsonb_build_object('teamId',team_id) FROM added
       )
       SELECT * FROM added`,
      [organizationId, teamId, actorId, userId],
    );
  }

  removeTeamMember(organizationId: string, actorId: string, teamId: string, userId: string) {
    return pool.query(
      `WITH removed AS (
         DELETE FROM team_members WHERE organization_id=$1 AND team_id=$3 AND user_id=$4 RETURNING team_id,user_id,organization_id
       ), event AS (
         INSERT INTO activity_events (organization_id,actor_id,entity_type,entity_id,action,payload)
         SELECT organization_id,$2,'team_member',user_id,'removed',jsonb_build_object('teamId',team_id) FROM removed
       )
       SELECT user_id FROM removed`,
      [organizationId, actorId, teamId, userId],
    );
  }

  listInvitations(organizationId: string) {
    return pool.query("SELECT id,email,role,status,created_at FROM invitations WHERE organization_id=$1 ORDER BY created_at DESC", [organizationId]);
  }

  createInvitation(organizationId: string, actorId: string, input: { email: string; role: string }) {
    return pool.query(
      `WITH created AS (
         INSERT INTO invitations (organization_id,email,role,invited_by)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (organization_id,email) DO UPDATE SET role=EXCLUDED.role,status='PENDING',invited_by=EXCLUDED.invited_by,created_at=NOW()
         RETURNING id,email,role,status,created_at
       ), event AS (
         INSERT INTO activity_events (organization_id,actor_id,entity_type,entity_id,action,payload)
         SELECT $1,$4,'invitation',id,'created',jsonb_build_object('email',email,'role',role) FROM created
       )
       SELECT * FROM created`,
      [organizationId, input.email, input.role, actorId],
    );
  }

  async acceptInvitation(actorId: string, invitationId: string) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const invitation = await client.query(
        `SELECT i.id,i.organization_id,i.email,i.role FROM invitations i
         JOIN users u ON LOWER(u.email)=LOWER(i.email)
         WHERE i.id=$1 AND i.status='PENDING' AND u.id=$2
         FOR UPDATE OF i`,
        [invitationId, actorId],
      );
      if (!invitation.rows[0]) {
        await client.query("ROLLBACK");
        return null;
      }
      const accepted = invitation.rows[0];
      await client.query(
        "INSERT INTO memberships (organization_id,user_id,role) VALUES ($1,$2,$3) ON CONFLICT (organization_id,user_id) DO UPDATE SET role=EXCLUDED.role",
        [accepted.organization_id, actorId, accepted.role],
      );
      await client.query("UPDATE invitations SET status='ACCEPTED' WHERE id=$1 AND organization_id=$2", [invitationId, accepted.organization_id]);
      await client.query(
        "INSERT INTO activity_events (organization_id,actor_id,entity_type,entity_id,action,payload) VALUES ($1,$2,'invitation',$3,'accepted',jsonb_build_object('email',$4::text))",
        [accepted.organization_id, actorId, invitationId, accepted.email],
      );
      await client.query("COMMIT");
      return accepted;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  revokeInvitation(organizationId: string, actorId: string, invitationId: string) {
    return pool.query(
      `WITH updated AS (
         UPDATE invitations SET status='REVOKED'
         WHERE id=$1 AND organization_id=$2 AND status='PENDING'
         RETURNING id,email
       ), event AS (
         INSERT INTO activity_events (organization_id,actor_id,entity_type,entity_id,action,payload)
         SELECT $2,$3,'invitation',id,'revoked',jsonb_build_object('email',email) FROM updated
       )
       SELECT * FROM updated`,
      [invitationId, organizationId, actorId],
    );
  }

  listMilestones(organizationId: string, projectId: string) {
    return pool.query("SELECT id,name,due_at,completed_at,created_at FROM milestones WHERE organization_id=$1 AND project_id=$2 ORDER BY created_at DESC", [organizationId, projectId]);
  }

  createMilestone(organizationId: string, actorId: string, projectId: string, input: { name: string; dueAt?: string }) {
    return pool.query(
      `WITH created AS (
         INSERT INTO milestones (organization_id,project_id,name,due_at)
         SELECT $1,p.id,$3,$4 FROM projects p WHERE p.id=$2 AND p.organization_id=$1
         RETURNING *
       ), event AS (
         INSERT INTO activity_events (organization_id,actor_id,entity_type,entity_id,action,payload)
         SELECT organization_id,$5,'milestone',id,'created',jsonb_build_object('name',name) FROM created
       )
       SELECT * FROM created`,
      [organizationId, projectId, input.name, input.dueAt || null, actorId],
    );
  }

  updateMilestone(organizationId: string, actorId: string, projectId: string, milestoneId: string, input: { name?: string; dueAt?: string | null; completed?: boolean }) {
    return pool.query(
      `WITH updated AS (
         UPDATE milestones m SET
           name=COALESCE($1,m.name),
           due_at=CASE WHEN $2::boolean THEN $3::timestamptz ELSE m.due_at END,
           completed_at=CASE WHEN $4::boolean THEN CASE WHEN $5::boolean THEN NOW() ELSE NULL END ELSE m.completed_at END
         FROM projects p
         WHERE m.id=$6 AND m.project_id=$7 AND m.organization_id=$8 AND p.id=m.project_id AND p.organization_id=$8
         RETURNING m.*
       ), event AS (
         INSERT INTO activity_events (organization_id,actor_id,entity_type,entity_id,action,payload)
         SELECT organization_id,$9,'milestone',id,'updated',jsonb_build_object('name',name,'completed_at',completed_at) FROM updated
       )
       SELECT id,name,due_at,completed_at,created_at FROM updated`,
      [input.name ?? null, input.dueAt !== undefined, input.dueAt ?? null, input.completed !== undefined, input.completed ?? false, milestoneId, projectId, organizationId, actorId],
    );
  }

  async tasks(organizationId: string, projectId: string, assigneeId?: string) {
    return pool.query(
      `SELECT t.id,t.project_id,p.name AS project_name,t.title,t.status,t.assignee_id,t.due_at,t.version,t.updated_at
       FROM tasks t JOIN projects p ON p.id=t.project_id AND p.organization_id=t.organization_id
       WHERE t.organization_id=$1 AND t.project_id=$2 AND ($3::uuid IS NULL OR t.assignee_id=$3)
       ORDER BY t.updated_at DESC`,
      [organizationId, projectId, assigneeId ?? null],
    );
  }

  async createTask(organizationId: string, actorId: string, projectId: string, input: { title: string; status: string; assigneeId?: string; dueAt?: string }) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const project = await client.query("SELECT id FROM projects WHERE id=$1 AND organization_id=$2", [projectId, organizationId]);
      if (!project.rows[0]) { await client.query("ROLLBACK"); return null; }
      if (input.assigneeId) {
        const member = await client.query("SELECT 1 FROM memberships WHERE organization_id=$1 AND user_id=$2", [organizationId, input.assigneeId]);
        if (!member.rows[0]) { await client.query("ROLLBACK"); return { kind: "invalid_assignee" as const }; }
      }
      const task = await client.query("INSERT INTO tasks (organization_id,project_id,title,status,assignee_id,due_at) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *", [organizationId, projectId, input.title, input.status, input.assigneeId || null, input.dueAt || null]);
      await client.query("INSERT INTO activity_events (organization_id,actor_id,entity_type,entity_id,action,payload) VALUES ($1,$2,'task',$3,'created',$4)", [organizationId, actorId, task.rows[0].id, input]);
      await client.query("COMMIT");
      return task.rows[0];
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  }

  async updateTask(organizationId: string, actorId: string, actorRole: string, projectId: string, taskId: string, input: { title?: string; status?: string; assigneeId?: string | null; dueAt?: string | null; version: number }) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const current = await client.query(
        `SELECT t.* FROM tasks t JOIN projects p ON p.id=t.project_id
         WHERE t.id=$1 AND t.project_id=$2 AND t.organization_id=$3 AND p.organization_id=$3
           AND ($4 <> 'MEMBER' OR t.assignee_id=$5)
         FOR UPDATE`,
        [taskId, projectId, organizationId, actorRole, actorId],
      );
      if (!current.rows[0]) { await client.query("ROLLBACK"); return { kind: "not_found" as const }; }
      if (current.rows[0].version !== input.version) { await client.query("ROLLBACK"); return { kind: "conflict" as const, current: current.rows[0] }; }
      if (input.assigneeId) {
        const member = await client.query("SELECT 1 FROM memberships WHERE organization_id=$1 AND user_id=$2", [organizationId, input.assigneeId]);
        if (!member.rows[0]) { await client.query("ROLLBACK"); return { kind: "invalid_assignee" as const }; }
      }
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
    return pool.query(
      `WITH task AS (SELECT id FROM tasks WHERE id=$1 AND organization_id=$2),
       created AS (
         INSERT INTO comments (organization_id,task_id,author_id,body)
         SELECT $2,$1,$3,$4 FROM task RETURNING *
       ), event AS (
         INSERT INTO activity_events (organization_id,actor_id,entity_type,entity_id,action,payload)
         SELECT organization_id,$3,'comment',id,'created',jsonb_build_object('taskId',task_id) FROM created
       )
       SELECT * FROM created`,
      [taskId, organizationId, actorId, body],
    );
  }

  activity(organizationId: string, page: number, limit: number) {
    const offset = (page - 1) * limit;
    return pool.query("SELECT id,actor_id,entity_type,entity_id,action,payload,created_at FROM activity_events WHERE organization_id=$1 ORDER BY created_at DESC LIMIT $2 OFFSET $3", [organizationId, limit, offset]);
  }
}
