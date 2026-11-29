import AppShell from "../../components/AppShell";

export default function TasksPage() {
  return <AppShell title="My tasks" eyebrow="Execution" allowedRoles={["OWNER", "PROJECT_MANAGER", "MEMBER"]}>
    <section className="dataPanel">
      <h2>Assigned work</h2>
      <div className="taskRow"><div><strong>Implement authentication</strong><p>WorkSphere Launch</p></div><span className="statusBadge">IN_PROGRESS</span></div>
    </section>
  </AppShell>;
}
