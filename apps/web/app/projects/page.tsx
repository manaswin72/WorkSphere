"use client";

import { useEffect, useState, type FormEvent } from "react";
import AppShell from "../../components/AppShell";
import { useAuth } from "../../lib/auth";

type Project = { id: string; name: string; status: string; updated_at: string };

export default function ProjectsPage() {
  const { token } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const loadProjects = async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/v1/projects`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Unable to load projects");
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
    if (name.trim().length < 2) {
      setError("Project name must contain at least 2 characters.");
      return;
    }
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/v1/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: name.trim(), status: "PLANNING" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Unable to create project");
      setName("");
      await loadProjects();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to create project");
    }
  };

  return <AppShell title="Projects" eyebrow="Planning">
    <div className="projectGrid">
      <form className="panelForm" onSubmit={createProject} noValidate>
        <h2>Create project</h2>
        <label htmlFor="project-name">Project name</label>
        <input id="project-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} />
        {error && <p className="formError" role="alert">{error}</p>}
        <button className="primary" type="submit">Create project</button>
      </form>
      <section className="dataPanel" aria-live="polite">
        <h2>Project list</h2>
        {loading ? <p>Loading projects...</p> : projects.length === 0 ? <p>No projects found.</p> : (
          <div className="tableWrap"><table><thead><tr><th>Name</th><th>Status</th></tr></thead><tbody>
            {projects.map((project) => <tr key={project.id}><td>{project.name}</td><td><span className="statusBadge">{project.status}</span></td></tr>)}
          </tbody></table></div>
        )}
      </section>
    </div>
  </AppShell>;
}
