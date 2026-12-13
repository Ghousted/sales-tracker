import { wsId } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { convertLead, deleteContact, deleteDeal, deleteLead } from "@/app/actions";
import ConfirmButton from "@/components/ConfirmButton";
import { ContactForm, DealForm, LeadForm } from "@/components/Forms";
import Notes from "@/components/Notes";
import SubmitButton from "@/components/SubmitButton";
import { EmailStatusTag, StageBadge, StatusBadge } from "@/components/Badges";
import { dealsForContact, getContact, getDeal, getLead, leadsForContact, listContacts, listIcps } from "@/lib/data";
import { formatDate, formatDateTime, formatPeso, timeAgo } from "@/lib/format";
import { PersonChip, Tile } from "@/components/Avatar";
import { siteUrl } from "@/lib/links";
import { LogCallButton } from "@/components/ActionDialog";

function Score({ label, value, max, unit }: { label: string; value: number; max: number; unit?: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="score">
      <span className={`score-bar${pct < 40 ? " low" : ""}`} aria-hidden="true">
        <span style={{ height: `${pct}%` }} />
      </span>
      <div>
        <div className="label">{label}</div>
        <div className="value">
          {value}
          {unit && <small>{unit}</small>}
        </div>
      </div>
    </div>
  );
}

function parseId(id: string): number {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) notFound();
  return n;
}

/* ---------- new ---------- */

export async function NewDeal({ error, stage }: { error?: string; stage?: string }) {
  const contacts = await listContacts(await wsId());
  return (
    <div className="narrow">
      <div className="page-head">
        <h1>New deal</h1>
      </div>
      <DealForm contacts={contacts} error={error} stage={stage} />
    </div>
  );
}

export async function NewLead({ error }: { error?: string }) {
  const ws = await wsId();
  const [contacts, icps] = await Promise.all([listContacts(ws), listIcps(ws, true)]);
  return (
    <div className="narrow">
      <div className="page-head">
        <h1>New lead</h1>
      </div>
      <LeadForm contacts={contacts} icps={icps} error={error} />
    </div>
  );
}

export function NewContact({ error }: { error?: string }) {
  return (
    <div className="narrow">
      <div className="page-head">
        <h1>New contact</h1>
      </div>
      <ContactForm error={error} />
    </div>
  );
}

/* ---------- detail ---------- */

export async function DealView({ id, error }: { id: string; error?: string }) {
  const dealId = parseId(id);
  const [deal, contacts] = await Promise.all([getDeal(await wsId(), dealId), listContacts(await wsId())]);
  if (!deal) notFound();

  return (
    <>
      <div className="page-head">
        <div className="record-head">
          <Tile name={deal.company || deal.title} />
          <div>
            <h1>{deal.title}</h1>
            <div className="record-meta">
              <StageBadge stage={deal.stage} />
              <span className="badge tabular">{formatPeso(deal.value)}</span>
              {deal.contact_name && <PersonChip name={deal.contact_name} />}
              <span>Edited {timeAgo(deal.updated_at)}</span>
            </div>
          </div>
        </div>
        <div className="actions">
          <form action={deleteDeal}>
            <input type="hidden" name="id" value={deal.id} />
            <ConfirmButton
              title="Delete this deal?"
              message={`"${deal.title}" and all of its notes will be removed. You cannot undo this.`}
            >
              Delete
            </ConfirmButton>
          </form>
        </div>
      </div>
      <div className="grid-2">
        <div>
          <DealForm deal={deal} contacts={contacts} error={error} />
          <p className="meta-line">
            <span>Created {formatDateTime(deal.created_at)}</span>
            <span>Updated {formatDateTime(deal.updated_at)}</span>
            {deal.lead_id && <Link href={`/leads/${deal.lead_id}`}>Original lead</Link>}
            {deal.contact_id && <Link href={`/contacts/${deal.contact_id}`}>{deal.contact_name}</Link>}
          </p>
        </div>
        <Notes type="deal" id={deal.id} />
      </div>
    </>
  );
}

export async function LeadView({ id, error }: { id: string; error?: string }) {
  const leadId = parseId(id);
  const ws = await wsId();
  const [lead, contacts, icps] = await Promise.all([getLead(ws, leadId), listContacts(ws), listIcps(ws)]);
  if (!lead) notFound();
  const dnc = lead.status === "Do not contact";
  const site = siteUrl(lead.website);

  return (
    <>
      <div className="page-head">
        <div className="record-head">
          <Tile name={lead.company} />
          <div>
            <h1>{lead.company}</h1>
            <div className="record-meta">
              <StatusBadge status={lead.status} />
              {lead.icp_name && <span className="badge orange">{lead.icp_name}</span>}
              {lead.contact_name && <PersonChip name={lead.contact_name} sub={lead.contact_role} />}
              <span>Added {timeAgo(lead.created_at)}</span>
            </div>
          </div>
        </div>
        {lead.fit_score != null && (
          <div className="scores">
            <Score label="Fit score" value={lead.fit_score} max={100} unit="/100" />
          </div>
        )}
        <div className="actions">
          <form action={deleteLead}>
            <input type="hidden" name="id" value={lead.id} />
            <ConfirmButton
              title="Delete this lead?"
              message={`${lead.company} and all of its notes will be removed. You cannot undo this.`}
            >
              Delete
            </ConfirmButton>
          </form>
          {lead.phone && !dnc && (
            <a href={`tel:${lead.phone.replace(/[^0-9+]/g, "")}`} className="btn">
              Call {lead.phone}
            </a>
          )}
          {!dnc && lead.status !== "Converted" && <LogCallButton leadId={lead.id} company={lead.company} className="btn" />}
          {lead.deal_id ? (
            <Link href={`/deals/${lead.deal_id}`} className="btn">
              Open deal
            </Link>
          ) : (
            !dnc && (
              <form action={convertLead}>
                <input type="hidden" name="id" value={lead.id} />
                <SubmitButton pendingText="Converting...">Convert to deal</SubmitButton>
              </form>
            )
          )}
        </div>
      </div>
      {dnc && (
        <div className="dnc-banner" role="alert">
          This company asked not to be contacted. Do not call or message them.
        </div>
      )}
      <div className="grid-2">
        <div className="stack">
          {(lead.brief || lead.signals || site || lead.last_contacted || lead.icp_name) && (
            <section className="panel" aria-labelledby={`glance-${lead.id}`}>
              <h2 id={`glance-${lead.id}`}>At a glance</h2>
              <dl className="facts">
                {lead.brief && (
                  <>
                    <dt>Brief</dt>
                    <dd>{lead.brief}</dd>
                  </>
                )}
                {lead.signals && (
                  <>
                    <dt>Signals</dt>
                    <dd>{lead.signals}</dd>
                  </>
                )}
                {site && (
                  <>
                    <dt>Website</dt>
                    <dd>
                      <a href={site} target="_blank" rel="noreferrer">
                        {lead.website}
                      </a>
                    </dd>
                  </>
                )}
                {lead.icp_name && (
                  <>
                    <dt>ICP</dt>
                    <dd>
                      <Link href={`/leads?icp=${lead.icp_id}`}>{lead.icp_name}</Link>
                    </dd>
                  </>
                )}
                <dt>Last call</dt>
                <dd>{lead.last_contacted ? formatDate(lead.last_contacted) : "Never"}</dd>
                {lead.fit_score != null && (
                  <>
                    <dt>Fit</dt>
                    <dd>{lead.fit_score}</dd>
                  </>
                )}
              </dl>
            </section>
          )}
          {/* Re-mount the form when the lead changes elsewhere (for example after logging a call), so it never shows stale values. */}
          <LeadForm
            key={[lead.status, lead.next_step, lead.next_date, lead.last_contacted, lead.phone].join("|")}
            lead={lead}
            contacts={contacts}
            icps={icps}
            error={error}
          />
          {lead.contact_ref_id && (
            <p className="meta-line">
              <span>
                Contact <Link href={`/contacts/${lead.contact_ref_id}`}>{lead.contact_name}</Link>
                {lead.contact_role ? `, ${lead.contact_role}` : ""}
                {lead.contact_matched && <span className="dim">. Matched by company name. Not linked yet.</span>}
              </span>
              {lead.contact_phone && <a href={`tel:${lead.contact_phone}`}>{lead.contact_phone}</a>}
            </p>
          )}
        </div>
        <Notes type="lead" id={lead.id} />
      </div>
    </>
  );
}

export async function ContactView({ id, error }: { id: string; error?: string }) {
  const contactId = parseId(id);
  const ws = await wsId();
  const [contact, deals, leads] = await Promise.all([
    getContact(ws, contactId),
    dealsForContact(ws, contactId),
    leadsForContact(ws, contactId),
  ]);
  if (!contact) notFound();

  return (
    <>
      <div className="page-head">
        <div className="record-head">
          <Tile name={contact.name} />
          <div>
            <h1>{contact.name}</h1>
            {(contact.role || contact.company) && (
              <div className="record-meta">
                <span>{[contact.role, contact.company].filter(Boolean).join(", ")}</span>
              </div>
            )}
            {contact.email && (
              <div className="record-meta">
                <span>{contact.email}</span>
                <EmailStatusTag status={contact.email_status} />
              </div>
            )}
          </div>
        </div>
        <div className="actions">
          {contact.email && (
            <a href={`mailto:${contact.email}`} className="btn">
              Email
            </a>
          )}
          {contact.phone && (
            <a href={`tel:${contact.phone}`} className="btn">
              Call
            </a>
          )}
          {contact.linkedin && (
            <a href={siteUrl(contact.linkedin) ?? "#"} target="_blank" rel="noreferrer" className="btn">
              LinkedIn
            </a>
          )}
          <form action={deleteContact}>
            <input type="hidden" name="id" value={contact.id} />
            <ConfirmButton
              title="Delete this contact?"
              message={`${contact.name} will be removed. Linked deals and leads stay.`}
            >
              Delete
            </ConfirmButton>
          </form>
        </div>
      </div>
      <div className="grid-2">
        <div className="stack">
          <ContactForm contact={contact} error={error} />
          <section className="panel" aria-labelledby="linked-title">
            <h2 id="linked-title">Deals and leads</h2>
            {deals.length === 0 && leads.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                Nothing linked yet.
              </p>
            ) : (
              <ul className="list-plain">
                {deals.map((d) => (
                  <li key={`d${d.id}`}>
                    <Link href={`/deals/${d.id}`}>{d.title}</Link>
                    <span className="due">
                      <StageBadge stage={d.stage} />
                      <span className="muted tabular">{formatPeso(d.value)}</span>
                    </span>
                  </li>
                ))}
                {leads.map((l) => (
                  <li key={`l${l.id}`}>
                    <Link href={`/leads/${l.id}`}>{l.company}</Link>
                    <span className="due">
                      <span className="tag">Lead</span>
                      <StatusBadge status={l.status} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <Notes type="contact" id={contact.id} />
      </div>
    </>
  );
}
