"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { LINKS } from "@/components/Nav";

function typing(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

/**
 * N: open the "new" form on this page. /: focus search. G then 1-7: go to a section.
 */
export default function Shortcuts() {
  const router = useRouter();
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
      } else if (e.key === "n") {
        const btn = document.querySelector<HTMLButtonElement>("[data-new]");
        if (btn) {
          e.preventDefault();
          btn.click();
        }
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
  }, [router]);

  return null;
}
