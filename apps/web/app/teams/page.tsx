"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import AppShell from "../../components/AppShell";
import FormField from "../../components/FormField";
import { apiRequest } from "../../lib/api";
import { useAuth } from "../../lib/auth";

type Member = { id: string; name: string; email: string; role: string };
type Team = { id: string; name: string; created_at: string; members: Member[] };

export default function TeamsPage() {
  const { token } = useAuth();
  const [teams, setTeams] = useState<Team[]>([]);
  const [organizationMembers, setOrganizationMembers] = useState<Member[]>([]);
  const [name, setName] = useState("");
  const [selectedMember, setSelectedMember] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadTeams = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const [teamList, members] = await Promise.all([
        apiRequest<Omit<Team, "members">[]>("/teams", token),
        apiRequest<Member[]>("/members", token),
      ]);
      const withMembers = await Promise.all(teamList.map(async (team) => ({
        ...team,
        members: await apiRequest<Member[]>(`/teams/${team.id}/members`, token),
      })));
      setTeams(withMembers);
      setOrganizationMembers(members);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load teams");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { void loadTeams(); }, [loadTeams]);

  const createTeam = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return setError("Your session has expired. Sign in again.");
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await apiRequest<Team>("/teams", token, { method: "POST", body: JSON.stringify({ name: name.trim() }) });
      setName("");
      setNotice("Team created.");
      await loadTeams();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to create team");
    } finally {
      setSaving(false);
    }
  };

  const addMember = async (team: Team) => {
    const userId = selectedMember[team.id];
    if (!token || !userId) return;
    setError("");
    setNotice("");
    try {
      await apiRequest<unknown>(`/teams/${team.id}/members`, token, {
        method: "POST",
        body: JSON.stringify({ userId }),
      });
      await loadTeams();
      setNotice("Team membership updated.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to add team member");
    }
  };

  const removeMember = async (team: Team, member: Member) => {
    if (!token) return;
    setError("");
    setNotice("");
    try {
      await apiRequest<{ user_id: string }>(`/teams/${team.id}/members/${member.id}`, token, { method: "DELETE" });
      setTeams((current) => current.map((item) => item.id === team.id
        ? { ...item, members: item.members.filter((person) => person.id !== member.id) }
        : item));
      setNotice("Team member removed.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to remove team member");
    }
  };

  return (
    <AppShell title="Teams" eyebrow="Organization" allowedRoles={["OWNER", "PROJECT_MANAGER"]}>
      <div className="projectGrid">
        <form className="panelForm" onSubmit={createTeam}>
          <h2>Create a team</h2>
          <FormField id="team-name" label="Team name">
            <input id="team-name" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={120} required />
          </FormField>
          <button className="primary" type="submit" disabled={saving} aria-busy={saving}>{saving ? "Creating..." : "Create team"}</button>
        </form>
        <section className="dataPanel" aria-labelledby="team-list-heading" aria-live="polite">
          <h2 id="team-list-heading">Organization teams</h2>
          {error && <p className="formError" role="alert">{error}</p>}
          {notice && <p className="formSuccess" role="status">{notice}</p>}
          {loading ? <p role="status">Loading teams...</p> : teams.length === 0 ? <p>No teams found.</p> : (
            <div className="teamList">
              {teams.map((team) => (
                <article className="teamCard" key={team.id}>
                  <h3>{team.name}</h3>
                  {team.members.length ? (
                    <ul className="memberList">
                      {team.members.map((member) => (
                        <li key={member.id}>
                          <span>{member.name} <small>{member.email}</small></span>
                          <button className="textButton" type="button" onClick={() => void removeMember(team, member)}>Remove</button>
                        </li>
                      ))}
                    </ul>
                  ) : <p>No members assigned yet.</p>}
                  <div className="memberActions">
                    <FormField id={`team-member-${team.id}`} label={`Add organization member to ${team.name}`}>
                      <select
                        id={`team-member-${team.id}`}
                        value={selectedMember[team.id] || ""}
                        onChange={(event) => setSelectedMember((current) => ({ ...current, [team.id]: event.target.value }))}
                      >
                        <option value="">Select a member</option>
                        {organizationMembers.map((member) => <option key={member.id} value={member.id}>{member.name} ({member.role})</option>)}
                      </select>
                    </FormField>
                    <button className="secondaryButton" type="button" disabled={!selectedMember[team.id]} onClick={() => void addMember(team)}>Add member</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
