"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  createContact,
  createDeal,
  createLead,
  logCall,
  saveContact,
  saveDeal,
  saveLead,
  saveScript,
  type ActionResult,
} from "@/app/actions";
import {
  CALL_OUTCOMES,
  CHANNELS,
  DEAL_STAGES,
  DEAL_TYPES,
  LEAD_STATUSES,
  SCRIPT_CATEGORIES,
  SOURCES,
  TIERS,
} from "@/lib/constants";
import type { Contact, Deal, Lead, Script } from "@/lib/data";
import Modal from "@/components/Modal";
import { PlusIcon } from "@/components/Icons";
import Select from "@/components/Select";
import SubmitButton from "@/components/SubmitButton";

type Opt = { value: string; label: string };

function contactOptions(contacts: Contact[]): Opt[] {
  return contacts.map((c) => ({
    value: String(c.id),
    label: c.company ? `${c.name} (${c.company})` : c.name,
  }));
}

/* ---------- field groups ---------- */

function DealFields({ deal, contacts }: { deal?: Deal | null; contacts: Contact[] }) {
  return (
    <div className="form-grid">
      <label className="field full">
        Deal name
        <input name="title" defaultValue={deal?.title ?? ""} placeholder="Branch inventory system" required autoFocus={!deal} autoComplete="off" />
      </label>
      <label className="field">
        Company
        <input name="company" defaultValue={deal?.company ?? ""} />
      </label>
      <label className="field">
        Main contact
        <Select name="contact_id" options={contactOptions(contacts)} defaultValue={deal?.contact_id} placeholder="No contact" />
      </label>
      <label className="field">
        Stage
        <Select name="stage" options={DEAL_STAGES} defaultValue={deal?.stage ?? "Qualified"} placeholder={null} />
      </label>
      <label className="field">
        Deal type
        <Select name="deal_type" options={DEAL_TYPES} defaultValue={deal?.deal_type} />
      </label>
      <label className="field">
        Value (PHP)
        <input name="value" inputMode="decimal" defaultValue={deal?.value ? String(deal.value) : ""} placeholder="0" />
      </label>
      <label className="field">
        Tier
        <Select name="tier" options={TIERS} defaultValue={deal?.tier} />
      </label>
      <label className="field">
        Source
        <Select name="source" options={SOURCES} defaultValue={deal?.source} />
      </label>
      <label className="field">
        Expected close
        <input type="date" name="expected_close" defaultValue={deal?.expected_close ?? ""} />
      </label>
      <label className="field">
        Next step
        <input name="next_step" defaultValue={deal?.next_step ?? ""} placeholder="Walk through discovery offer" />
      </label>
      <label className="field">
        Next step date
        <input type="date" name="next_date" defaultValue={deal?.next_date ?? ""} />
      </label>
    </div>
  );
}

function LeadFields({ lead, contacts }: { lead?: Lead | null; contacts: Contact[] }) {
  return (
    <div className="form-grid">
      <label className="field">
        Company
        <input name="company" defaultValue={lead?.company ?? ""} required autoFocus={!lead} autoComplete="organization" />
      </label>
      <label className="field">
        Status
        <Select name="status" options={LEAD_STATUSES} defaultValue={lead?.status ?? "New"} placeholder={null} />
      </label>
      <label className="field">
        Phone (business line)
        <input name="phone" type="tel" defaultValue={lead?.phone ?? ""} />
      </label>
      <label className="field">
        Website
        <input name="website" defaultValue={lead?.website ?? ""} placeholder="example.com" />
      </label>
      <label className="field">
        City
        <input name="city" defaultValue={lead?.city ?? ""} />
      </label>
      <label className="field">
        Branches
        <input name="branches" type="number" min={0} defaultValue={lead?.branches ?? ""} />
      </label>
      <label className="field">
        Tier
        <Select name="tier" options={TIERS} defaultValue={lead?.tier} />
      </label>
      <label className="field">
        Source
        <Select name="source" options={SOURCES} defaultValue={lead?.source} />
      </label>
      <label className="field">
        Contact
        <Select name="contact_id" options={contactOptions(contacts)} defaultValue={lead?.contact_id} placeholder="No contact" />
      </label>
      <label className="field">
        Fit score (0-100)
        <input name="fit_score" type="number" min={0} max={100} defaultValue={lead?.fit_score ?? ""} />
      </label>
      <label className="field">
        Next step
        <input name="next_step" defaultValue={lead?.next_step ?? ""} placeholder="First call" />
      </label>
      <label className="field">
        Next step date
        <input type="date" name="next_date" defaultValue={lead?.next_date ?? ""} />
      </label>
      <label className="field full">
        Buying signals
        <textarea name="signals" rows={2} defaultValue={lead?.signals ?? ""} placeholder="Opened a new branch, hiring inventory staff" />
      </label>
      <label className="field full">
        Brief
        <textarea name="brief" rows={3} defaultValue={lead?.brief ?? ""} placeholder="What they do, likely pain, suggested opening line" />
      </label>
      <label className="field full">
        Where the info came from (URL)
        <input name="source_url" defaultValue={lead?.source_url ?? ""} />
      </label>
    </div>
  );
}

function ContactFields({ contact }: { contact?: Contact | null }) {
  return (
    <div className="form-grid">
      <label className="field">
        Name
        <input name="name" defaultValue={contact?.name ?? ""} required autoFocus={!contact} autoComplete="name" />
      </label>
      <label className="field">
        Role
        <input name="role" defaultValue={contact?.role ?? ""} placeholder="Owner, Head of Operations" />
      </label>
      <label className="field">
        Company
        <input name="company" defaultValue={contact?.company ?? ""} />
      </label>
      <label className="field">
        Preferred channel
        <Select name="channel" options={CHANNELS} defaultValue={contact?.channel} />
      </label>
      <label className="field">
        Email
        <input type="email" name="email" defaultValue={contact?.email ?? ""} />
      </label>
      <label className="field">
        Phone
        <input name="phone" type="tel" defaultValue={contact?.phone ?? ""} />
      </label>
    </div>
  );
}

/* ---------- edit forms (detail pages) ---------- */

export function DealEditForm({ deal, contacts, error }: { deal: Deal; contacts: Contact[]; error?: string }) {
  return (
    <form action={saveDeal} className="panel">
      {error === "title" && <div className="alert">Please give the deal a name.</div>}
      <input type="hidden" name="id" value={deal.id} />
      <DealFields deal={deal} contacts={contacts} />
      <div className="form-actions">
        <button type="reset" className="btn quiet">Discard changes</button>
        <SubmitButton doneText="Saved">Save changes</SubmitButton>
      </div>
    </form>
  );
}

export function LeadEditForm({ lead, contacts, error }: { lead: Lead; contacts: Contact[]; error?: string }) {
  return (
    <form action={saveLead} className="panel">
      {error === "company" && <div className="alert">Please enter the company name.</div>}
      <input type="hidden" name="id" value={lead.id} />
      <LeadFields lead={lead} contacts={contacts} />
      <div className="form-actions">
        <button type="reset" className="btn quiet">Discard changes</button>
        <SubmitButton doneText="Saved">Save changes</SubmitButton>
      </div>
    </form>
  );
}

export function ContactEditForm({ contact, error }: { contact: Contact; error?: string }) {
  return (
    <form action={saveContact} className="panel">
      {error === "name" && <div className="alert">Please enter the contact&apos;s name.</div>}
      <input type="hidden" name="id" value={contact.id} />
      <ContactFields contact={contact} />
      <div className="form-actions">
        <button type="reset" className="btn quiet">Discard changes</button>
        <SubmitButton doneText="Saved">Save changes</SubmitButton>
      </div>
    </form>
  );
}

/* ---------- modal create forms ---------- */

function ModalForm({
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
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      action={async (fd) => {
        setError(null);
        const res = await action(fd);
        if (res.ok) {
          onDone();
          router.refresh();
        } else {
          setError(res.error);
        }
      }}
    >
      {error && <div className="alert">{error}</div>}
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

function useModal() {
  const [open, setOpen] = useState(false);
  return { open, show: () => setOpen(true), hide: () => setOpen(false) };
}

export function NewDealButton({ contacts, label = "New deal" }: { contacts: Contact[]; label?: string }) {
  const m = useModal();
  return (
    <>
      <button type="button" className="btn primary" onClick={m.show} data-new title={`${label} (N)`}>
        <PlusIcon />
        {label}
      </button>
      <Modal open={m.open} onClose={m.hide} title="New deal" wide>
        <ModalForm action={createDeal} onDone={m.hide} onCancel={m.hide} submitLabel="Create deal">
          <DealFields contacts={contacts} />
        </ModalForm>
      </Modal>
    </>
  );
}

export function NewLeadButton({ contacts, label = "New lead" }: { contacts: Contact[]; label?: string }) {
  const m = useModal();
  return (
    <>
      <button type="button" className="btn primary" onClick={m.show} data-new title={`${label} (N)`}>
        <PlusIcon />
        {label}
      </button>
      <Modal open={m.open} onClose={m.hide} title="New lead" wide>
        <ModalForm action={createLead} onDone={m.hide} onCancel={m.hide} submitLabel="Add lead">
          <LeadFields contacts={contacts} />
        </ModalForm>
      </Modal>
    </>
  );
}

export function NewContactButton({ label = "New contact" }: { label?: string }) {
  const m = useModal();
  return (
    <>
      <button type="button" className="btn primary" onClick={m.show} data-new title={`${label} (N)`}>
        <PlusIcon />
        {label}
      </button>
      <Modal open={m.open} onClose={m.hide} title="New contact" wide>
        <ModalForm action={createContact} onDone={m.hide} onCancel={m.hide} submitLabel="Add contact">
          <ContactFields />
        </ModalForm>
      </Modal>
    </>
  );
}

export function LogCallButton({ lead, className = "btn primary" }: { lead: Lead; className?: string }) {
  const m = useModal();
  return (
    <>
      <button type="button" className={className} onClick={m.show}>Log call</button>
      <Modal open={m.open} onClose={m.hide} title={`Log call: ${lead.company}`}>
        <ModalForm action={logCall} onDone={m.hide} onCancel={m.hide} submitLabel="Save call">
          <input type="hidden" name="lead_id" value={lead.id} />
          <div className="form-grid">
            <label className="field full">
              How did it go?
              <Select name="outcome" options={CALL_OUTCOMES} placeholder="Choose an outcome" required />
            </label>
            <label className="field full">
              Notes
              <textarea name="note" rows={3} placeholder="Who you spoke to, what they said, objections" />
            </label>
            <label className="field">
              Next step
              <input name="next_step" placeholder="Call back, send checklist" />
            </label>
            <label className="field">
              Next step date
              <input type="date" name="next_date" />
            </label>
          </div>
        </ModalForm>
      </Modal>
    </>
  );
}

export function ScriptModalButton({
  script,
  label,
  className = "btn primary",
}: {
  script?: Script;
  label: string;
  className?: string;
}) {
  const m = useModal();
  return (
    <>
      <button type="button" className={className} onClick={m.show}>{label}</button>
      <Modal open={m.open} onClose={m.hide} title={script ? "Edit script" : "New script"} wide>
        <ModalForm action={saveScript} onDone={m.hide} onCancel={m.hide} submitLabel={script ? "Save script" : "Add script"}>
          {script && <input type="hidden" name="id" value={script.id} />}
          <div className="form-grid">
            <label className="field">
              Category
              <Select name="category" options={SCRIPT_CATEGORIES} defaultValue={script?.category ?? "Cold call"} placeholder={null} />
            </label>
            <label className="field">
              Title
              <input name="title" defaultValue={script?.title ?? ""} required />
            </label>
            <label className="field full">
              Script
              <textarea name="body" rows={14} defaultValue={script?.body ?? ""} required />
            </label>
          </div>
        </ModalForm>
      </Modal>
    </>
  );
}
