"use client";

import { useEffect, useState } from "react";
import AppShell from "../../components/AppShell";
import { roleLayouts, useAuth } from "../../lib/auth";
import { apiRequest } from "../../lib/api";

type Organization = { id: string; name: string; slug: string } | null;

export default function DashboardPage() {
  const { token, user } = useAuth();
  const [organization, setOrganization] = useState<Organization>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    apiRequest<Organization>("/organizations/me", token)
      .then((result) => {
        setOrganization(result);
        if (!result) setError("No organization is linked to this account.");
      })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "Unable to load organization"));
  }, [token]);

  const profile = user ? roleLayouts[user.role] : null;
  return <AppShell title="Overview" eyebrow="Workspace">
    <section className="platformSummary" aria-labelledby="workspace-summary">
      <div>
        <p className="summaryLabel">{profile?.label || "Workspace"}</p>
        <h2 id="workspace-summary">{organization?.name || "Your workspace"}</h2>
      </div>
      <p>{profile?.summary}</p>
    </section>
    {error && <p className="formError" role="alert">{error}</p>}
    <section className="moduleGrid" aria-label="Workspace modules">
      <article className="moduleCard"><h2>Projects</h2><p>Browse organization projects and create delivery plans.</p></article>
      <article className="moduleCard"><h2>Tasks</h2><p>Track task status and keep work visible to the team.</p></article>
      <article className="moduleCard"><h2>Activity</h2><p>Review tenant-scoped changes recorded by the API.</p></article>
    </section>
  </AppShell>;
}
