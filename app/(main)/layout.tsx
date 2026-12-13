import Link from "next/link";
import Nav from "@/components/Nav";
import NewButton from "@/components/NewButton";
import Shortcuts from "@/components/Shortcuts";
import { logout } from "@/app/actions";

export default function MainLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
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
          <NewButton />
          <Nav />
          <div className="sidebar-foot">
            <form action={logout}>
              <button type="submit" className="btn quiet small">
                Sign out
              </button>
            </form>
          </div>
        </aside>
        <div className="shell-main">
          <main id="main" className="page">
            {children}
          </main>
        </div>
      </div>
      {modal}
      <Shortcuts />
    </>
  );
}
