import Link from "next/link";
import Nav from "@/components/Nav";
import { logout } from "@/app/actions";

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Link href="/pipeline" className="brand">
            Sales Tracker
          </Link>
          <Nav />
          <form action={logout} className="signout">
            <button type="submit" className="btn small">
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="page">{children}</main>
    </>
  );
}
