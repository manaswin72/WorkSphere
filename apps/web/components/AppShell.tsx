"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { roleCanView, roleLayouts, useAuth, type Role } from "../lib/auth";

type AppShellProps = {
  title: string;
  eyebrow: string;
  allowedRoles?: Role[];
  children: ReactNode;
};

export default function AppShell({ title, eyebrow, allowedRoles, children }: AppShellProps) {
  const { isReady, token, user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (isReady && !token) router.replace("/login");
  }, [isReady, token, router]);

  if (!isReady || !token || !user) return null;
  if (allowedRoles && !roleCanView(user.role, allowedRoles)) {
    return <main className="forbidden"><h1>Access denied</h1><p>This workspace is not available for the {user.role.replaceAll("_", " ").toLowerCase()} role.</p><Link href="/dashboard">Back to dashboard</Link></main>;
  }

  const layout = roleLayouts[user.role];
  const roleClass = user.role.toLowerCase().replaceAll("_", "-");

  return (
    <main className={`shell shell--${roleClass}`} data-role={user.role}>
      <a className="skipLink" href="#main-content">Skip to main content</a>
      <aside className="sidebar">
        <Link className="brand" href="/dashboard" aria-label="WorkSphere overview"><span className="brandMark">W</span><span>WorkSphere</span></Link>
        <p className="workspaceLabel">{layout.workspace}</p>
        <nav aria-label="Primary navigation">
          {layout.navigation
            .filter((item) => roleCanView(user.role, item.roles))
            .map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={pathname === item.href ? "active" : undefined}
                aria-current={pathname === item.href ? "page" : undefined}
              >
                {item.label}
              </Link>
            ))}
        </nav>
        <div className="sidebarFooter">
          <span className="roleLabel">{layout.label}</span>
          <button className="logoutButton" type="button" onClick={() => { logout(); router.replace("/login"); }}>Sign out</button>
        </div>
      </aside>
      <section className="content">
        <header className="pageHeader">
          <div><p className="eyebrow">{layout.workspace} · {eyebrow}</p><h1>{title}</h1></div>
          <span className="roleBadge" aria-label={`Signed in as ${layout.label}`}>{layout.label}</span>
        </header>
        <div id="main-content" tabIndex={-1}>{children}</div>
      </section>
    </main>
  );
}
