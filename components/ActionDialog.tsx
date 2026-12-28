"use client";

import { useEffect, useRef, useState } from "react";
import { deleteScript, logCall, saveScript, type ActionResult } from "@/app/actions";
import ConfirmButton from "@/components/ConfirmButton";
import { CloseIcon } from "@/components/Icons";
import Select from "@/components/Select";
import SubmitButton from "@/components/SubmitButton";
import { CALL_OUTCOMES, SCRIPT_CATEGORIES } from "@/lib/constants";
import type { Script } from "@/lib/data";
import type { CallContact } from "@/lib/gaps";

/**
 * A small dialog for quick actions (log a call, edit a script) that stays on the current page.
 * Uses the same look as the route modals.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="modal center"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open && (
        <div className="modal-frame">
          <div className="modal-bar">
            <span className="label">{title}</span>
            <button type="button" className="btn icon" onClick={onClose} title="Close (Esc)" aria-label="Close">
              <CloseIcon size={18} />
            </button>
          </div>
          <div className="modal-body">{children}</div>
        </div>
      )}
    </dialog>
  );
}

export function ActionForm({
  action,
  onDone,
  onCancel,
  submitLabel,
  children,
}: {
  action: (fd: FormData) => Promise<ActionResult>;
  onDone: () => void;
  onCancel: () => void;
  submitLabel: string;
  children: React.ReactNode;
}) {
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      action={async (fd) => {
        setError(null);
        const res = await action(fd);
        if (res.ok) {
          // A soft router refresh doesn't always repaint under the @modal slot, so reload.
          onDone();
          window.location.reload();
        } else {
          setError(res.error);
        }
      }}
    >
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      {children}
      <div className="form-actions">
        <button type="button" className="btn quiet" onClick={onCancel}>
          Cancel
        </button>
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}

/** Fields to capture the decision maker during a call. Shows only what the lead still lacks. */
function DecisionMakerFields({ contact }: { contact: CallContact | null }) {
  if (!contact) {
    return (
      <>
        <div className="fieldset-title">Decision maker</div>
        <label className="field">
          Name
          <input name="contact_name" placeholder="Who decides on this" autoComplete="off" />
        </label>
        <label className="field">
          Role
          <input name="contact_role" placeholder="Owner, clinic manager" autoComplete="off" />
        </label>
        <label className="field">
          Email
          <input type="email" name="contact_email" autoComplete="off" />
        </label>
        <label className="field">
          Direct phone
          <input type="tel" name="contact_phone" autoComplete="off" />
        </label>
      </>
    );
  }
  if (contact.email && contact.phone) return null;
  const first = contact.name.split(/\s+/)[0];
  return (
    <>
      <div className="fieldset-title">
        {contact.name}
        {contact.role ? `, ${contact.role}` : ""}
      </div>
      <input type="hidden" name="contact_id" value={contact.id} />
      {!contact.email && (
        <label className="field">
          {first}&rsquo;s email
          <input type="email" name="contact_email" autoComplete="off" />
        </label>
      )}
      {!contact.phone && (
        <label className="field">
          {first}&rsquo;s direct phone
          <input type="tel" name="contact_phone" autoComplete="off" />
        </label>
      )}
    </>
  );
}

export function LogCallButton({
  leadId,
  company,
  contact = null,
  className = "btn primary",
}: {
  leadId: number;
  company: string;
  contact?: CallContact | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        Log call
      </button>
      <Dialog open={open} onClose={close} title={`Log call · ${company}`}>
        <div className="page-head">
          <h1>How did it go?</h1>
        </div>
        <ActionForm action={logCall} onDone={close} onCancel={close} submitLabel="Save call">
          <input type="hidden" name="lead_id" value={leadId} />
          <div className="form-grid">
            <label className="field full">
              Outcome
              <Select name="outcome" options={CALL_OUTCOMES} placeholder="Choose an outcome" required />
            </label>
            <label className="field full">
              Notes
              <textarea name="note" rows={3} placeholder="What they said, objections, best time to call" />
            </label>
            <DecisionMakerFields contact={contact} />
            <div className="fieldset-title">Next step</div>
            <label className="field">
              Next step
              <input name="next_step" placeholder="Call back, send checklist" autoComplete="off" />
            </label>
            <label className="field">
              Due date
              <input type="date" name="next_date" />
            </label>
          </div>
        </ActionForm>
      </Dialog>
    </>
  );
}

export function ScriptButton({
  script,
  label,
  className = "btn primary",
}: {
  script?: Script;
  label: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {label}
      </button>
      <Dialog open={open} onClose={close} title={script ? "Edit script" : "New script"}>
        <div className="page-head">
          <h1>{script ? script.title : "New script"}</h1>
        </div>
        <ActionForm action={saveScript} onDone={close} onCancel={close} submitLabel={script ? "Save script" : "Add script"}>
          {script && <input type="hidden" name="id" value={script.id} />}
          <div className="form-grid">
            <label className="field">
              Category
              <Select name="category" options={SCRIPT_CATEGORIES} defaultValue={script?.category ?? "Cold call"} placeholder={null} />
            </label>
            <label className="field">
              Title
              <input name="title" defaultValue={script?.title ?? ""} required autoComplete="off" />
            </label>
            <label className="field full">
              Script
              <textarea name="body" rows={14} defaultValue={script?.body ?? ""} required />
            </label>
          </div>
        </ActionForm>
      </Dialog>
    </>
  );
}

/** Delete a script and refresh the list in place. */
export function DeleteScriptButton({ script }: { script: Script }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      action={async (fd) => {
        setError(null);
        const res = await deleteScript(fd);
        if (res.ok) window.location.reload();
        else setError(res.error);
      }}
    >
      <input type="hidden" name="id" value={script.id} />
      <ConfirmButton title="Delete this script?" message={`"${script.title}" will be removed.`} className="btn small danger">
        {error ? "Retry delete" : "Delete"}
      </ConfirmButton>
    </form>
  );
}
