"use client";

import { useId, useRef } from "react";
import { useFormStatus } from "react-dom";

function ConfirmSubmit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn danger solid" disabled={pending} autoFocus>
      {pending ? "Deleting..." : children}
    </button>
  );
}

/**
 * Must sit inside a <form>. Opens a confirm dialog; the dialog's confirm
 * button submits the enclosing form.
 */
export default function ConfirmButton({
  children,
  title,
  message,
  confirmLabel = "Delete",
  className = "btn danger",
}: {
  children: React.ReactNode;
  title: string;
  message: string;
  confirmLabel?: string;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  return (
    <>
      <button type="button" className={className} onClick={() => ref.current?.showModal()}>
        {children}
      </button>
      <dialog
        ref={ref}
        className="modal confirm"
        role="alertdialog"
        aria-labelledby={titleId}
        aria-describedby={descId}
        onClick={(e) => {
          if (e.target === ref.current) ref.current?.close();
        }}
      >
        <h2 id={titleId}>{title}</h2>
        <p id={descId}>{message}</p>
        <div className="form-actions">
          <button type="button" className="btn" onClick={() => ref.current?.close()}>
            Cancel
          </button>
          <ConfirmSubmit>{confirmLabel}</ConfirmSubmit>
        </div>
      </dialog>
    </>
  );
}
