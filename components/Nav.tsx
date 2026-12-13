"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookIcon,
  BriefcaseIcon,
  CrosshairIcon,
  FileTextIcon,
  KanbanIcon,
  PhoneIcon,
  TargetIcon,
  UsersIcon,
} from "@/components/Icons";

export const LINKS = [
  { href: "/pipeline", label: "Pipeline", key: "1", section: "Sell", Icon: KanbanIcon },
  { href: "/deals", label: "Deals", key: "2", section: "Sell", Icon: BriefcaseIcon, count: "deals" },
  { href: "/leads", label: "Leads", key: "3", section: "Sell", Icon: TargetIcon, count: "leads" },
  { href: "/calls", label: "Calls", key: "4", section: "Sell", Icon: PhoneIcon, count: "calls" },
  { href: "/contacts", label: "Contacts", key: "5", section: "Sell", Icon: UsersIcon, count: "contacts" },
  { href: "/icps", label: "ICPs", key: "6", section: "Find", Icon: CrosshairIcon, count: "icps" },
  { href: "/scripts", label: "Scripts", key: "7", section: "Guide", Icon: FileTextIcon },
  { href: "/playbook", label: "Playbook", key: "8", section: "Guide", Icon: BookIcon },
] as const;

export type NavCounts = Partial<Record<"deals" | "leads" | "calls" | "contacts" | "icps", number>>;

export default function Nav({ counts = {} }: { counts?: NavCounts }) {
  const pathname = usePathname();
  return (
    <nav className="nav" aria-label="Main">
      {LINKS.map((l, i) => {
        const n = "count" in l ? counts[l.count] : undefined;
        return (
          <span key={l.href} style={{ display: "contents" }}>
            {i > 0 && l.section !== LINKS[i - 1].section && <span className="nav-divider" role="separator" />}
            <Link
              href={l.href}
              prefetch
              aria-current={pathname.startsWith(l.href) ? "page" : undefined}
              title={`${l.label} (G then ${l.key})`}
            >
              <l.Icon size={17} />
              <span className="nav-label">{l.label}</span>
              {n ? <span className="nav-count">{n}</span> : null}
            </Link>
          </span>
        );
      })}
    </nav>
  );
}
