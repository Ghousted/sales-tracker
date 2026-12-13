"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const LINKS = [
  { href: "/pipeline", label: "Pipeline", key: "1", section: "Sell" },
  { href: "/deals", label: "Deals", key: "2", section: "Sell" },
  { href: "/leads", label: "Leads", key: "3", section: "Sell" },
  { href: "/calls", label: "Calls", key: "4", section: "Sell" },
  { href: "/contacts", label: "Contacts", key: "5", section: "Sell" },
  { href: "/icps", label: "ICPs", key: "6", section: "Find" },
  { href: "/scripts", label: "Scripts", key: "7", section: "Guide" },
  { href: "/playbook", label: "Playbook", key: "8", section: "Guide" },
];

export default function Nav() {
  const pathname = usePathname();
  return (
    <nav className="nav" aria-label="Main">
      {LINKS.map((l, i) => (
        <span key={l.href} style={{ display: "contents" }}>
          {l.section !== LINKS[i - 1]?.section && <span className="nav-section">{l.section}</span>}
          <Link
            href={l.href}
            prefetch
            aria-current={pathname.startsWith(l.href) ? "page" : undefined}
            title={`${l.label} (G then ${l.key})`}
          >
            {l.label}
            <span className="key" aria-hidden="true">
              G{l.key}
            </span>
          </Link>
        </span>
      ))}
    </nav>
  );
}
