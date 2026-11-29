"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { roleCanView, useAuth, type Role } from "../lib/auth";

type AppShellProps = {
  title: string;
  eyebrow: string;
  allowedRoles?: Role[];
  children: ReactNode;
};

export default function AppShell({ title, eyebrow, allowedRoles, children }: AppShellProps) {
  const { token, user, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!token) router.replace("/login");
  }, [token, router]);

  if (!token || !user) return null;
  if (allowedRoles && !roleCanView(user.role, allowedRoles)) {
    return <main className="forbidden"><h1>Access denied</h1><p>This workspace is not available for the {user.role.replaceAll("_", " ").toLowerCase()} role.</p><Link href="/dashboard">Back to dashboard</Link></main>;
  }

  const navigation = [
    { href: "/dashboard", label: "Overview", roles: ["PLATFORM_ADMIN", "OWNER", "PROJECT_MANAGER", "MEMBER", "AUDITOR"] as Role[] },
    { href: "/projects", label: "Projects", roles: ["PLATFORM_ADMIN", "OWNER", "PROJECT_MANAGER", "MEMBER", "AUDITOR"] as Role[] },
    { href: "/tasks", label: "My tasks", roles: ["OWNER", "PROJECT_MANAGER", "MEMBER"] as Role[] },
    { href: "/analytics", label: "Analytics", roles: ["PLATFORM_ADMIN", "OWNER", "PROJECT_MANAGER", "AUDITOR"] as Role[] },
    { href: "/audit", label: "Audit", roles: ["PLATFORM_ADMIN", "AUDITOR"] as Role[] },
  ].filter((item) => roleCanView(user.role, item.roles));

  return (
    <main className="shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <Link className="brand" href="/dashboard" aria-label="WorkSphere overview"><span className="brandMark">W</span><span>WorkSphere</span></Link>
        <nav>{navigation.map((item) => <Link key={item.href} href={item.href}>{item.label}</Link>)}</nav>
        <button className="logoutButton" type="button" onClick={() => { logout(); router.replace("/login"); }}>Sign out</button>
      </aside>
      <section className="content">
        <header className="pageHeader">
          <div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1></div>
          <span className="roleBadge">{user.role.replaceAll("_", " ")}</span>
        </header>
        {children}
      </section>
    </main>
  );
}
