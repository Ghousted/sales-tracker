"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PlusIcon } from "@/components/Icons";

/** The "new" route that fits the current section. */
export function newHrefFor(pathname: string) {
  if (pathname.startsWith("/leads") || pathname.startsWith("/calls")) return { href: "/leads/new", label: "Add lead" };
  if (pathname.startsWith("/contacts")) return { href: "/contacts/new", label: "Add contact" };
  return { href: "/deals/new", label: "Add deal" };
}

export default function NewButton() {
  const pathname = usePathname();
  // These pages have their own create button.
  if (["/icps", "/scripts", "/workspaces", "/profile"].some((p) => pathname.startsWith(p))) return null;
  const { href, label } = newHrefFor(pathname);
  return (
    <Link href={href} className="btn primary small new-btn" title={`${label} (N)`}>
      <PlusIcon size={16} />
      {label}
    </Link>
  );
}
