"use client";

import { useEffect, useState } from "react";
import AppShell from "../../components/AppShell";
import { apiRequest } from "../../lib/api";
import { useAuth } from "../../lib/auth";

type Activity = {
  id: string;
  actor_id: string | null;
  entity_type: string;
  entity_id: string;
  action: string;
  payload: Record<string, unknown>;
  created_at: string;
};

export default function AuditPage() {
  const { token } = useAuth();
  const [events, setEvents] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    const loadActivity = async () => {
      try {
        const result = await apiRequest<{ data: Activity[] }>("/activity", token);
        setEvents(result.data);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Unable to load activity");
      } finally {
        setLoading(false);
      }
    };
    void loadActivity();
  }, [token]);

  return (
    <AppShell title="Activity" eyebrow="Governance" allowedRoles={["PLATFORM_ADMIN", "OWNER", "PROJECT_MANAGER", "AUDITOR"]}>
      <section className="dataPanel" aria-labelledby="activity-heading" aria-live="polite">
        <h2 id="activity-heading">Organization activity</h2>
        <p>Changes are loaded from the tenant-scoped API activity history.</p>
        {error && <p className="formError" role="alert">{error}</p>}
        {loading ? <p role="status">Loading activity...</p> : events.length === 0 ? <p>No activity recorded yet.</p> : (
          <ol className="activityList">
            {events.map((event) => (
              <li key={event.id}>
                <div>
                  <strong>{event.action} · {event.entity_type}</strong>
                  <p>{event.actor_id ? `Actor ${event.actor_id}` : "System"} · {event.entity_id}</p>
                </div>
                <time dateTime={event.created_at}>{new Date(event.created_at).toLocaleString()}</time>
              </li>
            ))}
          </ol>
        )}
      </section>
    </AppShell>
  );
}
