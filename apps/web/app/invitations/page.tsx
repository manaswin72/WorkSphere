"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import AppShell from "../../components/AppShell";
import FormField from "../../components/FormField";
import { apiRequest } from "../../lib/api";
import { useAuth } from "../../lib/auth";

type Role = "OWNER" | "PROJECT_MANAGER" | "MEMBER" | "AUDITOR";
type Invitation = { id: string; email: string; role: Role; status: string; created_at: string };
const inviteRoles: Role[] = ["PROJECT_MANAGER", "MEMBER", "AUDITOR", "OWNER"];

export default function InvitationsPage() {
  const { token, user } = useAuth();
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("MEMBER");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadInvitations = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      setInvitations(await apiRequest<Invitation[]>("/invitations", token));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load invitations");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { void loadInvitations(); }, [loadInvitations]);

  const createInvitation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return setError("Your session has expired. Sign in again.");
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await apiRequest<Invitation>("/invitations", token, {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), role }),
      });
      setEmail("");
      setNotice("Invitation recorded. The invited person must already have an account to accept it.");
      await loadInvitations();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to create invitation");
    } finally {
      setSaving(false);
    }
  };

  const revokeInvitation = async (invitation: Invitation) => {
    if (!token) return;
    setError("");
    setNotice("");
    try {
      await apiRequest<Invitation>(`/invitations/${invitation.id}/revoke`, token, { method: "POST" });
      setNotice(`Invitation for ${invitation.email} revoked.`);
      await loadInvitations();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to revoke invitation");
    }
  };

  return (
    <AppShell title="Invitations" eyebrow="Organization" allowedRoles={["OWNER", "PROJECT_MANAGER"]}>
      <div className="projectGrid">
        <form className="panelForm" onSubmit={createInvitation}>
          <h2>Invite a member</h2>
          <FormField id="invite-email" label="Email">
            <input id="invite-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </FormField>
          <FormField id="invite-role" label="Organization role">
            <select id="invite-role" value={role} onChange={(event) => {
              const nextRole = inviteRoles.find((value) => value === event.target.value);
              if (nextRole) setRole(nextRole);
            }}>
              {inviteRoles
                .filter((inviteRole) => user?.role !== "PROJECT_MANAGER" || (inviteRole !== "OWNER" && inviteRole !== "AUDITOR"))
                .map((inviteRole) => <option key={inviteRole} value={inviteRole}>{inviteRole.replaceAll("_", " ")}</option>)}
            </select>
          </FormField>
          <button className="primary" type="submit" disabled={saving} aria-busy={saving}>{saving ? "Saving..." : "Create invitation"}</button>
        </form>
        <section className="dataPanel" aria-labelledby="invitation-list-heading" aria-live="polite">
          <h2 id="invitation-list-heading">Invitation history</h2>
          {error && <p className="formError" role="alert">{error}</p>}
          {notice && <p className="formSuccess" role="status">{notice}</p>}
          {loading ? <p role="status">Loading invitations...</p> : invitations.length === 0 ? <p>No invitations found.</p> : (
            <div className="tableWrap">
              <table>
                <thead><tr><th>Email</th><th>Role</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {invitations.map((invitation) => (
                    <tr key={invitation.id}>
                      <td>{invitation.email}</td>
                      <td>{invitation.role.replaceAll("_", " ")}</td>
                      <td>{invitation.status}</td>
                      <td>{invitation.status === "PENDING" && <button className="textButton" type="button" onClick={() => void revokeInvitation(invitation)}>Revoke</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
