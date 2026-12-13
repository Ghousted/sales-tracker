import Link from "next/link";
import Nav, { type NavCounts } from "@/components/Nav";
import Shortcuts from "@/components/Shortcuts";
import Topbar from "@/components/Topbar";
import SidebarSearch from "@/components/SidebarSearch";
import WorkspaceSwitcher from "@/components/WorkspaceSwitcher";
import Avatar from "@/components/Avatar";
import { LogOutIcon } from "@/components/Icons";
import { logout } from "@/app/actions";
import { requireContext } from "@/lib/auth";
import { sql } from "@/lib/db";
import { CALLABLE_STATUSES } from "@/lib/constants";

async function navCounts(ws: number): Promise<NavCounts> {
  const rows = await sql<NavCounts>(
    `SELECT
       (SELECT COUNT(*)::int FROM deals WHERE workspace_id = $1 AND stage NOT IN ('Won', 'Lost')) AS deals,
       (SELECT COUNT(*)::int FROM leads WHERE workspace_id = $1) AS leads,
       (SELECT COUNT(*)::int FROM leads WHERE workspace_id = $1 AND status = ANY($2::text[])) AS calls,
       (SELECT COUNT(*)::int FROM contacts WHERE workspace_id = $1) AS contacts,
       (SELECT COUNT(*)::int FROM icps WHERE workspace_id = $1 AND active) AS icps`,
    [ws, CALLABLE_STATUSES as unknown as string[]]
  );
  return rows[0] ?? {};
}

export default async function MainLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  const { user, workspace, workspaces } = await requireContext();
  const counts = await navCounts(workspace.id);
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <div className="shell">
        <aside className="sidebar" aria-label="Sidebar">
          <Link href="/pipeline" className="brand">
            <span className="brand-mark" aria-hidden="true">
              S
            </span>
            Sales Tracker
          </Link>
          <SidebarSearch />
          <WorkspaceSwitcher current={workspace.id} workspaces={workspaces.map((w) => ({ id: w.id, name: w.name }))} />
          <Nav counts={counts} />
          <div className="sidebar-foot">
            <Link href="/profile" className="me" title="Profile and agent access">
              <Avatar name={user.name || user.email} size={28} />
              <span className="me-text">
                <span className="me-name">{user.name || "Profile"}</span>
                <span className="me-email">{user.email}</span>
              </span>
            </Link>
            <form action={logout}>
              <button type="submit" className="btn icon" aria-label="Sign out" title="Sign out">
                <LogOutIcon size={17} />
              </button>
            </form>
          </div>
        </aside>
        <div className="frame">
          <Topbar company={workspace.name} />
          <main id="main" className="page">
            {!user.has_password && (
              <div className="alert" role="alert">
                You signed in with the shared password. <Link href="/profile?setup=1">Set your own password</Link> to
                secure your account.
              </div>
            )}
            {children}
          </main>
        </div>
      </div>
      {modal}
      <Shortcuts />
    </>
  );
}
