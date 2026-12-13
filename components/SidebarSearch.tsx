"use client";

import { usePathname, useRouter } from "next/navigation";
import { SearchIcon } from "@/components/Icons";

/** Jumps to the search box of the current list, or to the leads list when the page has none. */
export default function SidebarSearch() {
  const router = useRouter();
  const pathname = usePathname();
  function go() {
    const box = document.querySelector<HTMLInputElement>("[data-search]");
    if (box) {
      box.focus();
      box.select();
    } else if (!pathname.startsWith("/leads")) {
      router.push("/leads");
      setTimeout(() => document.querySelector<HTMLInputElement>("[data-search]")?.focus(), 400);
    }
  }
  return (
    <button type="button" className="side-search" onClick={go}>
      <SearchIcon size={16} />
      <span>Search...</span>
      <span className="kbd" aria-hidden="true">
        /
      </span>
    </button>
  );
}
