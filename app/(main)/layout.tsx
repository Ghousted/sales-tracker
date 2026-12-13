import Link from "next/link";
import Nav from "@/components/Nav";
import NewButton from "@/components/NewButton";
import Shortcuts from "@/components/Shortcuts";
import WorkspaceSwitcher from "@/components/WorkspaceSwitcher";
import { logout } from "@/app/actions";
import { requireContext } from "@/lib/auth";

export default async function MainLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  const { user, workspace, workspaces } = await requireContext();
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <div className="shell">
        <aside className="sidebar" aria-label="Sidebar">
          <Link href="/pipeline" className="brand">
            Sales Tracker
          </Link>
          <WorkspaceSwitcher current={workspace.id} workspaces={workspaces.map((w) => ({ id: w.id, name: w.name }))} />
          <NewButton />
          <Nav />
          <div className="sidebar-foot">
            <Link href="/profile" className="me" title="Profile and agent access">
              <span className="me-name">{user.name || "Profile"}</span>
              <span className="me-email">{user.email}</span>
            </Link>
            <form action={logout}>
              <button type="submit" className="btn quiet small">
                Sign out
              </button>
            </form>
          </div>
        </aside>
        <div className="shell-main">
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
