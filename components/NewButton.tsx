"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PlusIcon } from "@/components/Icons";

/** The "new" route that fits the current section. */
export function newHrefFor(pathname: string) {
  if (pathname.startsWith("/leads") || pathname.startsWith("/calls")) return { href: "/leads/new", label: "New lead" };
  if (pathname.startsWith("/contacts")) return { href: "/contacts/new", label: "New contact" };
  return { href: "/deals/new", label: "New deal" };
}

export default function NewButton() {
  const pathname = usePathname();
  const { href, label } = newHrefFor(pathname);
  return (
    <Link href={href} className="btn primary small new-btn" title={`${label} (N)`}>
      <PlusIcon />
      {label}
      <span className="kbd" aria-hidden="true">
        N
      </span>
    </Link>
  );
}
