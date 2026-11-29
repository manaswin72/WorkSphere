"use client";

import { useCallback, useEffect, useState } from "react";
import AppShell from "../../components/AppShell";
import { apiRequest } from "../../lib/api";
import { useAuth } from "../../lib/auth";

type Project = { id: string; name: string };
type ProjectList = { data: Project[] };
type Task = {
  id: string;
  project_id: string;
  project_name: string;
  title: string;
  status: "TODO" | "IN_PROGRESS" | "DONE" | "BLOCKED";
  version: number;
  due_at: string | null;
};

const taskStatuses: Task["status"][] = ["TODO", "IN_PROGRESS", "DONE", "BLOCKED"];

export default function TasksPage() {
  const { token, user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingTaskId, setSavingTaskId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loadTasks = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const projects = await apiRequest<ProjectList>("/projects", token);
      const taskLists = await Promise.all(
        projects.data.map((project) => apiRequest<Task[]>(`/projects/${project.id}/tasks`, token)),
      );
      setTasks(taskLists.flat());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load tasks");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const changeStatus = async (task: Task, status: Task["status"]) => {
    if (!token) {
      setError("Your session has expired. Sign in again.");
      return;
    }
    setSavingTaskId(task.id);
    setError("");
    try {
      const updated = await apiRequest<Task>(`/projects/${task.project_id}/tasks/${task.id}`, token, {
        method: "PATCH",
        body: JSON.stringify({ status, version: task.version }),
      });
      setTasks((current) => current.map((item) => item.id === task.id ? { ...item, ...updated } : item));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to update task");
      if (caught instanceof Error && caught.message.includes("refresh")) {
        await loadTasks();
        setError(caught.message);
      }
    } finally {
      setSavingTaskId(null);
    }
  };

  return (
    <AppShell title={user?.role === "MEMBER" ? "My tasks" : "Project tasks"} eyebrow="Execution" allowedRoles={["OWNER", "PROJECT_MANAGER", "MEMBER"]}>
      <section className="dataPanel" aria-labelledby="task-list-heading">
        <div className="panelHeading">
          <div>
            <h2 id="task-list-heading">{user?.role === "MEMBER" ? "Your assigned work" : "Organization task list"}</h2>
            <p>Update status to keep your team informed.</p>
          </div>
          <button className="secondaryButton" type="button" onClick={() => void loadTasks()} disabled={loading}>
            Refresh
          </button>
        </div>
        {error && <p className="formError" role="alert">{error}</p>}
        {loading ? <p role="status">Loading tasks...</p> : tasks.length === 0 ? <p>No tasks found for this workspace.</p> : (
          <div className="taskList">
            {tasks.map((task) => (
              <article className="taskRow" key={task.id}>
                <div>
                  <strong>{task.title}</strong>
                  <p>{task.project_name}{task.due_at ? ` · Due ${new Date(task.due_at).toLocaleDateString()}` : ""}</p>
                </div>
                <label className="statusControl">
                  <span className="visuallyHidden">Status for {task.title}</span>
                  <select
                    value={task.status}
                    onChange={(event) => {
                      const status = taskStatuses.find((value) => value === event.target.value);
                      if (status) void changeStatus(task, status);
                    }}
                    disabled={savingTaskId === task.id}
                    aria-busy={savingTaskId === task.id}
                  >
                    {taskStatuses.map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}
                  </select>
                </label>
              </article>
            ))}
          </div>
        )}
      </section>
    </AppShell>
  );
}
