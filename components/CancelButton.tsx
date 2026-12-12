"use client";

import { useRouter } from "next/navigation";

/** Closes a route modal, or goes back a page. Falls back to a link when there is no history. */
export default function CancelButton({
  children = "Cancel",
  fallbackHref = "/pipeline",
}: {
  children?: React.ReactNode;
  fallbackHref?: string;
}) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn quiet"
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push(fallbackHref);
      }}
    >
      {children}
    </button>
  );
}
