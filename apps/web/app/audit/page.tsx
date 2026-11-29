import AppShell from "../../components/AppShell";

export default function AuditPage() {
  return <AppShell title="Audit" eyebrow="Governance" allowedRoles={["PLATFORM_ADMIN", "AUDITOR"]}>
    <section className="dataPanel">
      <h2>Activity and audit records</h2>
      <p>Audit access is limited to platform administrators and auditors. Activity history is tenant-scoped by the API.</p>
    </section>
  </AppShell>;
}
