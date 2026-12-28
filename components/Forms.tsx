import { saveContact, saveDeal, saveLead } from "@/app/actions";
import { CHANNELS, DEAL_STAGES, DEAL_TYPES, LEAD_STATUSES, SOURCES, TIERS } from "@/lib/constants";
import type { Contact, Deal, Icp, Lead } from "@/lib/data";
import Link from "next/link";
import CancelButton from "@/components/CancelButton";
import Select from "@/components/Select";
import SubmitButton from "@/components/SubmitButton";

type Opt = { value: string; label: string };

function contactOptions(contacts: Contact[]): Opt[] {
  return contacts.map((c) => ({
    value: String(c.id),
    label: c.company ? `${c.name} (${c.company})` : c.name,
  }));
}

function Actions({
  editing,
  createLabel,
  fallbackHref,
  cancelHref,
}: {
  editing: boolean;
  createLabel: string;
  fallbackHref: string;
  cancelHref?: string;
}) {
  return (
    <div className="form-actions">
      {editing && cancelHref ? (
        <Link href={cancelHref} className="btn quiet" replace scroll={false}>
          Cancel
        </Link>
      ) : editing ? (
        <button type="reset" className="btn quiet">
          Discard changes
        </button>
      ) : (
        <CancelButton fallbackHref={fallbackHref} />
      )}
      <SubmitButton doneText={editing ? "Saved" : undefined}>{editing ? "Save changes" : createLabel}</SubmitButton>
    </div>
  );
}

function formClass(editing: boolean) {
  return editing ? "panel" : "panel is-new";
}

export function DealForm({
  deal,
  contacts,
  error,
  stage,
  cancelHref,
}: {
  deal?: Deal | null;
  contacts: Contact[];
  error?: string;
  stage?: string;
  cancelHref?: string;
}) {
  const editing = !!deal;
  const initialStage = deal?.stage ?? (DEAL_STAGES.includes(stage as never) ? stage : "Qualified");
  return (
    <form action={saveDeal} className={formClass(editing)}>
      {error === "title" && <div className="alert" role="alert">Please give the deal a name.</div>}
      {deal && <input type="hidden" name="id" value={deal.id} />}
      <div className="form-grid">
        <label className="field full">
          Deal name
          <input
            name="title"
            defaultValue={deal?.title ?? ""}
            placeholder="Branch inventory system"
            required
            autoFocus={!editing}
            autoComplete="off"
          />
        </label>
        <label className="field">
          Company
          <input name="company" defaultValue={deal?.company ?? ""} autoComplete="organization" />
        </label>
        <label className="field">
          Main contact
          <Select name="contact_id" options={contactOptions(contacts)} defaultValue={deal?.contact_id} placeholder="No contact" />
        </label>
        <label className="field">
          Stage
          <Select name="stage" options={DEAL_STAGES} defaultValue={initialStage} placeholder={null} />
        </label>
        <label className="field">
          Deal type
          <Select name="deal_type" options={DEAL_TYPES} defaultValue={deal?.deal_type} />
        </label>
        <label className="field">
          Value (PHP)
          <input
            name="value"
            inputMode="decimal"
            defaultValue={deal?.value ? String(deal.value) : ""}
            placeholder="0"
            autoComplete="off"
          />
        </label>

        <div className="fieldset-title">Next step</div>
        <label className="field">
          What happens next
          <input name="next_step" defaultValue={deal?.next_step ?? ""} placeholder="Walk through proposal" autoComplete="off" />
        </label>
        <label className="field">
          Due date
          <input type="date" name="next_date" defaultValue={deal?.next_date ?? ""} />
        </label>

        <div className="fieldset-title">Details</div>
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
      </div>
      <Actions editing={editing} createLabel="Create deal" fallbackHref="/pipeline" cancelHref={cancelHref} />
    </form>
  );
}

export function LeadForm({
  lead,
  contacts,
  icps = [],
  error,
  cancelHref,
}: {
  lead?: Lead | null;
  contacts: Contact[];
  icps?: Icp[];
  error?: string;
  /** When set, the form shows a Cancel link to this page in place of "Discard changes". */
  cancelHref?: string;
}) {
  const editing = !!lead;
  return (
    <form action={saveLead} className={formClass(editing)}>
      {error === "company" && <div className="alert" role="alert">Please enter the company name.</div>}
      {lead && <input type="hidden" name="id" value={lead.id} />}
      <div className="form-grid">
        <label className="field">
          Company
          <input name="company" defaultValue={lead?.company ?? ""} required autoFocus={!editing} autoComplete="organization" />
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
          <input name="branches" type="number" min={0} inputMode="numeric" defaultValue={lead?.branches ?? ""} />
        </label>

        <div className="fieldset-title">For calling</div>
        <label className="field">
          Business phone
          <input name="phone" type="tel" defaultValue={lead?.phone ?? ""} autoComplete="off" />
        </label>
        <label className="field">
          Website
          <input name="website" defaultValue={lead?.website ?? ""} placeholder="example.com" autoComplete="off" />
        </label>
        <label className="field">
          City
          <input name="city" defaultValue={lead?.city ?? ""} autoComplete="off" />
        </label>
        <label className="field">
          Fit score (0-100)
          <input name="fit_score" type="number" min={0} max={100} inputMode="numeric" defaultValue={lead?.fit_score ?? ""} />
        </label>
        <label className="field full">
          Buying signals
          <textarea name="signals" rows={2} defaultValue={lead?.signals ?? ""} placeholder="Opened a new branch, hiring inventory staff" />
        </label>
        <label className="field full">
          Brief
          <textarea name="brief" rows={3} defaultValue={lead?.brief ?? ""} placeholder="What they do, likely pain, suggested opening line" />
        </label>

        <div className="fieldset-title">Next step</div>
        <label className="field">
          What happens next
          <input name="next_step" defaultValue={lead?.next_step ?? ""} placeholder="First call" autoComplete="off" />
        </label>
        <label className="field">
          Due date
          <input type="date" name="next_date" defaultValue={lead?.next_date ?? ""} />
        </label>

        <div className="fieldset-title">Details</div>
        <label className="field">
          Tier
          <Select name="tier" options={TIERS} defaultValue={lead?.tier} />
        </label>
        <label className="field">
          Source
          <Select name="source" options={SOURCES} defaultValue={lead?.source} />
        </label>
        <label className="field">
          ICP
          <Select
            name="icp_id"
            options={icps.map((i) => ({ value: String(i.id), label: i.name }))}
            defaultValue={lead?.icp_id}
            placeholder="No ICP"
          />
        </label>
        <label className="field full">
          Where the info came from (link)
          <input name="source_url" defaultValue={lead?.source_url ?? ""} autoComplete="off" />
        </label>
      </div>
      <Actions editing={editing} createLabel="Add lead" fallbackHref="/leads" cancelHref={cancelHref} />
    </form>
  );
}

export function ContactForm({
  contact,
  error,
  cancelHref,
}: {
  contact?: Contact | null;
  error?: string;
  cancelHref?: string;
}) {
  const editing = !!contact;
  return (
    <form action={saveContact} className={formClass(editing)}>
      {error === "name" && <div className="alert" role="alert">Please enter the contact&apos;s name.</div>}
      {contact && <input type="hidden" name="id" value={contact.id} />}
      <div className="form-grid">
        <label className="field">
          Name
          <input name="name" defaultValue={contact?.name ?? ""} required autoFocus={!editing} autoComplete="name" />
        </label>
        <label className="field">
          Role
          <input name="role" defaultValue={contact?.role ?? ""} placeholder="Operations head" autoComplete="organization-title" />
        </label>
        <label className="field">
          Company
          <input name="company" defaultValue={contact?.company ?? ""} autoComplete="organization" />
        </label>
        <label className="field">
          Preferred channel
          <Select name="channel" options={CHANNELS} defaultValue={contact?.channel} />
        </label>
        <label className="field">
          Email
          <input type="email" name="email" defaultValue={contact?.email ?? ""} autoComplete="email" />
        </label>
        <label className="field">
          Phone
          <input type="tel" name="phone" defaultValue={contact?.phone ?? ""} autoComplete="tel" />
        </label>
        <label className="field full">
          LinkedIn
          <input name="linkedin" defaultValue={contact?.linkedin ?? ""} placeholder="linkedin.com/in/..." autoComplete="off" />
        </label>
      </div>
      <Actions editing={editing} createLabel="Add contact" fallbackHref="/contacts" cancelHref={cancelHref} />
    </form>
  );
}
