"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { LINKS } from "@/components/Nav";
import { newHrefFor } from "@/components/NewButton";

function typing(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

/**
 * N: new item for this section. /: focus search. G then 1-8: go to a section.
 */
export default function Shortcuts() {
  const router = useRouter();
  const pathname = usePathname();
  const pendingG = useRef(0);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      if (document.querySelector("dialog[open]")) return;

      if (pendingG.current && Date.now() - pendingG.current < 1200) {
        pendingG.current = 0;
        const link = LINKS.find((l) => l.key === e.key);
        if (link) {
          e.preventDefault();
          router.push(link.href);
        }
        return;
      }
      if (e.key === "g") {
        pendingG.current = Date.now();
        return;
      }
      if (e.key === "n") {
        e.preventDefault();
        const own = document.querySelector<HTMLElement>("[data-new]");
        if (own) own.click();
        else router.push(newHrefFor(pathname).href);
      } else if (e.key === "/") {
        const search = document.querySelector<HTMLInputElement>("[data-search]");
        if (search) {
          e.preventDefault();
          search.focus();
          search.select();
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, pathname]);

  return null;
}
