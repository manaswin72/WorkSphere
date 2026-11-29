export type Role = "PLATFORM_ADMIN" | "OWNER" | "PROJECT_MANAGER" | "MEMBER" | "AUDITOR";

export type AuthUser = {
  sub: string;
  organizationId: string;
  role: Role;
};

export const roleLayouts: Record<Role, { label: string; workspace: string; summary: string; navigation: { href: string; label: string; roles: Role[] }[] }> = {
  PLATFORM_ADMIN: {
    label: "Platform administrator",
    workspace: "Platform console",
    summary: "Review platform operations and organization workspaces.",
    navigation: [
      { href: "/dashboard", label: "Overview", roles: ["PLATFORM_ADMIN"] },
      { href: "/projects", label: "Projects", roles: ["PLATFORM_ADMIN"] },
      { href: "/analytics", label: "Analytics", roles: ["PLATFORM_ADMIN"] },
      { href: "/audit", label: "Audit", roles: ["PLATFORM_ADMIN"] },
    ],
  },
  OWNER: {
    label: "Organization owner",
    workspace: "Organization workspace",
    summary: "Manage your organization's projects and delivery health.",
    navigation: [
      { href: "/dashboard", label: "Overview", roles: ["OWNER"] },
      { href: "/projects", label: "Projects", roles: ["OWNER"] },
      { href: "/teams", label: "Teams", roles: ["OWNER"] },
      { href: "/invitations", label: "Invitations", roles: ["OWNER"] },
      { href: "/tasks", label: "Tasks", roles: ["OWNER"] },
      { href: "/analytics", label: "Analytics", roles: ["OWNER"] },
      { href: "/audit", label: "Activity", roles: ["OWNER"] },
    ],
  },
  PROJECT_MANAGER: {
    label: "Project manager",
    workspace: "Delivery workspace",
    summary: "Coordinate project work and keep delivery moving.",
    navigation: [
      { href: "/dashboard", label: "Overview", roles: ["PROJECT_MANAGER"] },
      { href: "/projects", label: "Projects", roles: ["PROJECT_MANAGER"] },
      { href: "/teams", label: "Teams", roles: ["PROJECT_MANAGER"] },
      { href: "/invitations", label: "Invitations", roles: ["PROJECT_MANAGER"] },
      { href: "/tasks", label: "Tasks", roles: ["PROJECT_MANAGER"] },
      { href: "/analytics", label: "Analytics", roles: ["PROJECT_MANAGER"] },
      { href: "/audit", label: "Activity", roles: ["PROJECT_MANAGER"] },
    ],
  },
  MEMBER: {
    label: "Member",
    workspace: "My workspace",
    summary: "Focus on assigned work and the projects you contribute to.",
    navigation: [
      { href: "/dashboard", label: "Overview", roles: ["MEMBER"] },
      { href: "/projects", label: "Projects", roles: ["MEMBER"] },
      { href: "/tasks", label: "My tasks", roles: ["MEMBER"] },
    ],
  },
  AUDITOR: {
    label: "Auditor",
    workspace: "Read-only workspace",
    summary: "Review organization activity and read-only delivery reports.",
    navigation: [
      { href: "/dashboard", label: "Overview", roles: ["AUDITOR"] },
      { href: "/analytics", label: "Analytics", roles: ["AUDITOR"] },
      { href: "/audit", label: "Activity", roles: ["AUDITOR"] },
    ],
  },
};

export function decodeUser(token: string): AuthUser | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded: unknown = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")));
    if (!decoded || typeof decoded !== "object") return null;
    const value = decoded as Record<string, unknown>;
    const roles = Object.keys(roleLayouts) as Role[];
    if (
      typeof value.sub !== "string" ||
      typeof value.organizationId !== "string" ||
      typeof value.role !== "string" ||
      !roles.includes(value.role as Role) ||
      (typeof value.exp === "number" && value.exp * 1000 <= Date.now())
    ) return null;
    return { sub: value.sub, organizationId: value.organizationId, role: value.role as Role };
  } catch {
    return null;
  }
}

export function roleCanView(role: Role, allowed: Role[]) {
  return role === "PLATFORM_ADMIN" || allowed.includes(role);
}
