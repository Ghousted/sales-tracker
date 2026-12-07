import Link from "next/link";
import { saveContact, saveDeal, saveLead } from "@/app/actions";
import { CHANNELS, DEAL_STAGES, LEAD_STATUSES, SOURCES, TIERS } from "@/lib/constants";
import type { Contact, Deal, Lead } from "@/lib/data";
import Select from "@/components/Select";
import SubmitButton from "@/components/SubmitButton";

type Opt = { value: string; label: string };

function contactOptions(contacts: Contact[]): Opt[] {
  return contacts.map((c) => ({
    value: String(c.id),
    label: c.company ? `${c.name} (${c.company})` : c.name,
  }));
}

export function DealForm({
  deal,
  contacts,
  error,
}: {
  deal?: Deal | null;
  contacts: Contact[];
  error?: string;
}) {
  return (
    <form action={saveDeal} className="panel">
      {error === "title" && <div className="alert">Please give the deal a name.</div>}
      {deal && <input type="hidden" name="id" value={deal.id} />}
      <div className="form-grid">
        <label className="field full">
          Deal name
          <input name="title" defaultValue={deal?.title ?? ""} placeholder="e.g. Branch inventory system" required />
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
          Next step
          <input name="next_step" defaultValue={deal?.next_step ?? ""} placeholder="e.g. Walk through proposal" />
        </label>
        <label className="field">
          Next step date
          <input type="date" name="next_date" defaultValue={deal?.next_date ?? ""} />
        </label>
        <label className="field">
          Expected close
          <input type="date" name="expected_close" defaultValue={deal?.expected_close ?? ""} />
        </label>
      </div>
      <div className="form-actions">
        <Link href={deal ? "/deals" : "/pipeline"} className="btn">
          Back
        </Link>
        <SubmitButton>{deal ? "Save changes" : "Create deal"}</SubmitButton>
      </div>
    </form>
  );
}

export function LeadForm({
  lead,
  contacts,
  error,
}: {
  lead?: Lead | null;
  contacts: Contact[];
  error?: string;
}) {
  return (
    <form action={saveLead} className="panel">
      {error === "company" && <div className="alert">Please enter the company name.</div>}
      {lead && <input type="hidden" name="id" value={lead.id} />}
      <div className="form-grid">
        <label className="field">
          Company
          <input name="company" defaultValue={lead?.company ?? ""} required />
        </label>
        <label className="field">
          Contact
          <Select name="contact_id" options={contactOptions(contacts)} defaultValue={lead?.contact_id} placeholder="No contact" />
        </label>
        <label className="field">
          Status
          <Select name="status" options={LEAD_STATUSES} defaultValue={lead?.status ?? "New"} placeholder={null} />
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
          Next step
          <input name="next_step" defaultValue={lead?.next_step ?? ""} placeholder="e.g. Send first message" />
        </label>
        <label className="field">
          Next step date
          <input type="date" name="next_date" defaultValue={lead?.next_date ?? ""} />
        </label>
      </div>
      <div className="form-actions">
        <Link href="/leads" className="btn">
          Back
        </Link>
        <SubmitButton>{lead ? "Save changes" : "Add lead"}</SubmitButton>
      </div>
    </form>
  );
}

export function ContactForm({ contact, error }: { contact?: Contact | null; error?: string }) {
  return (
    <form action={saveContact} className="panel">
      {error === "name" && <div className="alert">Please enter the contact's name.</div>}
      {contact && <input type="hidden" name="id" value={contact.id} />}
      <div className="form-grid">
        <label className="field">
          Name
          <input name="name" defaultValue={contact?.name ?? ""} required />
        </label>
        <label className="field">
          Role
          <input name="role" defaultValue={contact?.role ?? ""} placeholder="e.g. Owner, Operations head" />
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
          <input name="phone" defaultValue={contact?.phone ?? ""} />
        </label>
      </div>
      <div className="form-actions">
        <Link href="/contacts" className="btn">
          Back
        </Link>
        <SubmitButton>{contact ? "Save changes" : "Add contact"}</SubmitButton>
      </div>
    </form>
  );
}
