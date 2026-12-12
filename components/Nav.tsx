"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const LINKS = [
  { href: "/pipeline", label: "Pipeline", key: "1" },
  { href: "/deals", label: "Deals", key: "2" },
  { href: "/leads", label: "Leads", key: "3" },
  { href: "/calls", label: "Calls", key: "4" },
  { href: "/contacts", label: "Contacts", key: "5" },
  { href: "/scripts", label: "Scripts", key: "6" },
  { href: "/playbook", label: "Playbook", key: "7" },
];

export default function Nav() {
  const pathname = usePathname();
  return (
    <nav className="nav" aria-label="Main">
      {LINKS.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={pathname.startsWith(l.href) ? "page" : undefined}
          title={`${l.label} (G then ${l.key})`}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
