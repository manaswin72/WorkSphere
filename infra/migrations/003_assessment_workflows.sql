ALTER TYPE membership_role ADD VALUE IF NOT EXISTS 'PLATFORM_ADMIN';

ALTER TABLE projects
  ADD CONSTRAINT projects_id_organization_unique UNIQUE (id, organization_id);

ALTER TABLE teams
  ADD CONSTRAINT teams_id_organization_unique UNIQUE (id, organization_id);

ALTER TABLE team_members
  ADD CONSTRAINT team_members_team_organization_fk
    FOREIGN KEY (team_id, organization_id)
    REFERENCES teams (id, organization_id) ON DELETE CASCADE,
  ADD CONSTRAINT team_members_membership_fk
    FOREIGN KEY (organization_id, user_id)
    REFERENCES memberships (organization_id, user_id) ON DELETE CASCADE;

ALTER TABLE milestones
  ADD CONSTRAINT milestones_project_organization_fk
    FOREIGN KEY (project_id, organization_id)
    REFERENCES projects (id, organization_id) ON DELETE CASCADE;

ALTER TABLE tasks
  ADD CONSTRAINT tasks_project_organization_fk
    FOREIGN KEY (project_id, organization_id)
    REFERENCES projects (id, organization_id) ON DELETE CASCADE;

ALTER TABLE comments
  ADD CONSTRAINT comments_task_organization_fk
    FOREIGN KEY (task_id, organization_id)
    REFERENCES tasks (id, organization_id) ON DELETE CASCADE;

ALTER TABLE subtasks
  ADD CONSTRAINT subtasks_task_organization_fk
    FOREIGN KEY (task_id, organization_id)
    REFERENCES tasks (id, organization_id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS team_members_organization_idx ON team_members (organization_id, team_id);
CREATE INDEX IF NOT EXISTS comments_task_created_idx ON comments (task_id, created_at);
