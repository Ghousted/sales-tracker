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
      <header className="topbar">
        <div className="topbar-inner">
          <Link href="/pipeline" className="brand">
            Sales Tracker
          </Link>
          <Nav />
          <div className="topbar-actions">
            <NewButton />
            <form action={logout}>
              <button type="submit" className="btn quiet small">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main id="main" className="page">
        {children}
      </main>
      {modal}
      <Shortcuts />
    </>
  );
}
