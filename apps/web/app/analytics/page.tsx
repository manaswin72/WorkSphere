import AppShell from "../../components/AppShell";

export default function AnalyticsPage() {
  return <AppShell title="Analytics" eyebrow="Delivery" allowedRoles={["PLATFORM_ADMIN", "OWNER", "PROJECT_MANAGER", "AUDITOR"]}>
    <section className="dataPanel">
      <h2>FastAPI analytics service</h2>
      <p>Open the validated analytics API and review project health, workload, and cycle-time contracts.</p>
      <a className="primaryLink" href="http://localhost:8000/docs" target="_blank" rel="noreferrer">Open analytics docs</a>
    </section>
  </AppShell>;
}
