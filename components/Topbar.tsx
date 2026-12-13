"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import NewButton from "@/components/NewButton";
import { LINKS } from "@/components/Nav";
import { ArrowLeftIcon, BuildingIcon, ChevronRightIcon } from "@/components/Icons";

const EXTRA: Record<string, string> = { "/profile": "Profile", "/workspaces": "Companies" };

/** Back button, breadcrumbs and the main action, at the top of the main panel. */
export default function Topbar({ company }: { company: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const section = LINKS.find((l) => pathname.startsWith(l.href));
  const sectionHref = section?.href ?? Object.keys(EXTRA).find((k) => pathname.startsWith(k));
  const sectionLabel = section?.label ?? (sectionHref ? EXTRA[sectionHref] : null);
  const rest = sectionHref ? pathname.slice(sectionHref.length).split("/").filter(Boolean) : [];
  const leaf = rest[0] === "new" ? "New" : rest[0] ? "Details" : null;

  return (
    <header className="topbar">
      <button type="button" className="btn icon" onClick={() => router.back()} aria-label="Go back" title="Go back">
        <ArrowLeftIcon size={18} />
      </button>
      <span className="topbar-sep" aria-hidden="true" />
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/workspaces" className="crumb-item">
          <BuildingIcon size={15} />
          {company}
        </Link>
        {sectionLabel && sectionHref && (
          <>
            <ChevronRightIcon size={14} className="crumb-sep" />
            {leaf ? (
              <Link href={sectionHref} className="crumb-item">
                {sectionLabel}
              </Link>
            ) : (
              <span className="crumb-item current" aria-current="page">
                {sectionLabel}
              </span>
            )}
          </>
        )}
        {leaf && (
          <>
            <ChevronRightIcon size={14} className="crumb-sep" />
            <span className="crumb-item current" aria-current="page">
              {leaf}
            </span>
          </>
        )}
      </nav>
      <div className="topbar-actions">
        <NewButton />
      </div>
    </header>
  );
}
