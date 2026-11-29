"use client";

import { useEffect, useState, type FormEvent } from "react";
import AppShell from "../../components/AppShell";
import { useAuth } from "../../lib/auth";
import { apiRequest } from "../../lib/api";
import FormField from "../../components/FormField";

type Project = { id: string; name: string; status: string; updated_at: string };
type ProjectList = { data: Project[]; pagination: { page: number; limit: number; total: number } };

export default function ProjectsPage() {
  const { token, user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadProjects = async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest<ProjectList>("/projects", token);
      setProjects(data.data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load projects");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadProjects(); }, [token]);

  const createProject = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!token) {
      setError("Your session has expired. Sign in again.");
      return;
    }
    setSaving(true);
    try {
      await apiRequest<Project>("/projects", token, {
        method: "POST",
        body: JSON.stringify({ name: name.trim(), status: "PLANNING" }),
      });
      setName("");
      setNotice("Project created.");
      await loadProjects();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to create project");
    } finally {
      setSaving(false);
    }
  };

  const canCreate = user?.role === "OWNER" || user?.role === "PROJECT_MANAGER" || user?.role === "PLATFORM_ADMIN";
  return <AppShell title="Projects" eyebrow="Planning" allowedRoles={["PLATFORM_ADMIN", "OWNER", "PROJECT_MANAGER", "MEMBER"]}>
    <div className="projectGrid">
      {canCreate && <form className="panelForm" onSubmit={createProject}>
        <h2>Create project</h2>
        <FormField id="project-name" label="Project name">
          <input id="project-name" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={120} required />
        </FormField>
        {error && <p className="formError" role="alert">{error}</p>}
        {notice && <p className="formSuccess" role="status">{notice}</p>}
        <button className="primary" type="submit" disabled={saving} aria-busy={saving}>{saving ? "Creating..." : "Create project"}</button>
      </form>}
      <section className="dataPanel" aria-live="polite">
        <h2>Project list</h2>
        {!canCreate && error && <p className="formError" role="alert">{error}</p>}
        {loading ? <p>Loading projects...</p> : projects.length === 0 ? <p>No projects found.</p> : (
          <div className="tableWrap"><table><thead><tr><th>Name</th><th>Status</th></tr></thead><tbody>
            {projects.map((project) => <tr key={project.id}><td>{project.name}</td><td><span className="statusBadge">{project.status}</span></td></tr>)}
          </tbody></table></div>
        )}
      </section>
    </div>
  </AppShell>;
}
