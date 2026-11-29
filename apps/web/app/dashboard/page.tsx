"use client";

import { useEffect, useState } from "react";
import AppShell from "../../components/AppShell";
import { useAuth } from "../../lib/auth";

type Organization = { id: string; name: string; slug: string } | null;

export default function DashboardPage() {
  const { token } = useAuth();
  const [organization, setOrganization] = useState<Organization>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/v1/organizations/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load organization");
        return response.json();
      })
      .then(setOrganization)
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Unable to load organization"));
  }, [token]);

  return <AppShell title="Overview" eyebrow="Workspace">
    {error && <p className="formError" role="alert">{error}</p>}
    <section className="summaryCard">
      <p className="summaryLabel">Current organization</p>
      <h2>{organization?.name || "Loading organization..."}</h2>
      <p>Tenant-scoped project and workflow workspace</p>
    </section>
  </AppShell>;
}
