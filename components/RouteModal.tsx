"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { CloseIcon, ExpandIcon } from "@/components/Icons";

/**
 * Route modal. Opens when a link is soft-navigated (intercepted route).
 * Closing goes back in history, so the page behind it stays as it was.
 */
export default function RouteModal({
  children,
  label,
  variant = "center",
  fullHref,
}: {
  children: React.ReactNode;
  label: string;
  variant?: "center" | "drawer";
  fullHref?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  function close() {
    router.back();
  }

  return (
    <dialog
      ref={ref}
      className={`modal ${variant}`}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modal-frame">
        <div className="modal-bar">
          <span className="label">{label}</span>
          {fullHref && (
            <a href={fullHref} className="btn icon" title="Open as full page" aria-label="Open as full page">
              <ExpandIcon />
            </a>
          )}
          <button type="button" className="btn icon" onClick={close} title="Close (Esc)" aria-label="Close">
            <CloseIcon size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </dialog>
  );
}
