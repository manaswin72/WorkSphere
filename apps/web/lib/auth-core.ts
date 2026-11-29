export type Role = "PLATFORM_ADMIN" | "OWNER" | "PROJECT_MANAGER" | "MEMBER" | "AUDITOR";

export type AuthUser = {
  sub: string;
  organizationId: string;
  role: Role;
};

export function decodeUser(token: string): AuthUser | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const decoded = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    if (!decoded.sub || !decoded.organizationId || !decoded.role) return null;
    return { sub: decoded.sub, organizationId: decoded.organizationId, role: decoded.role };
  } catch {
    return null;
  }
}

export function roleCanView(role: Role, allowed: Role[]) {
  return role === "PLATFORM_ADMIN" || allowed.includes(role);
}
