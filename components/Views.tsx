import { wsId } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { convertLead, deleteContact, deleteDeal, deleteLead } from "@/app/actions";
import ConfirmButton from "@/components/ConfirmButton";
import { ContactForm, DealForm, LeadForm } from "@/components/Forms";
import Notes from "@/components/Notes";
import SubmitButton from "@/components/SubmitButton";
import { DueDate, EmailStatusTag, Fit, StageBadge, StatusBadge } from "@/components/Badges";
import { dealsForContact, getContact, getDeal, getLead, leadsForContact, listContacts, listIcps } from "@/lib/data";
import { formatDate, formatDateTime, formatPeso, timeAgo, todayManila } from "@/lib/format";
import { plural, points } from "@/lib/text";
import { PersonChip, Tile } from "@/components/Avatar";
import { siteUrl } from "@/lib/links";
import { LogCallButton } from "@/components/ActionDialog";

/** "reyessantos.ph" from "https://www.reyessantos.ph/about". */
function domainOf(url: string | null): string {
  if (!url) return "";
  return url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const empty = children == null || children === "" || children === false;
  return (
    <div className="field-row">
      <dt>{label}</dt>
      <dd>{empty ? <span className="unset">Not set</span> : children}</dd>
    </div>
  );
}

export async function LeadView({ id, error, edit }: { id: string; error?: string; edit?: boolean }) {
  const leadId = parseId(id);
  const ws = await wsId();
  const [lead, contacts, icps] = await Promise.all([getLead(ws, leadId), listContacts(ws), listIcps(ws)]);
  if (!lead) notFound();
  const dnc = lead.status === "Do not contact";
  const site = siteUrl(lead.website);
  const sourceLink = siteUrl(lead.source_url);
  const today = todayManila();
  const editing = edit || !!error;
  const href = `/leads/${lead.id}`;
  const signals = points(lead.signals);
  const where = [lead.city, lead.branches != null ? plural(lead.branches, "branch", "branches") : null].filter(Boolean);

  return (
    <>
      <div className="page-head">
        <div className="record-head">
          <Tile name={lead.company} />
          <div className="record-title">
            <h1>{lead.company}</h1>
            <div className="record-meta">
              <StatusBadge status={lead.status} />
              {where.length > 0 && <span>{where.join(" · ")}</span>}
              {site && (
                <a href={site} target="_blank" rel="noreferrer" className="record-link">
                  {domainOf(lead.website)}
                </a>
              )}
              <Fit score={lead.fit_score} />
            </div>
          </div>
        </div>
        {!editing && (
          <div className="actions">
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
            <Link href={`${href}?edit=1`} className="btn" replace scroll={false}>
              Edit
            </Link>
          </div>
        )}
      </div>
      {dnc && (
        <div className="dnc-banner" role="alert">
          This company asked not to be contacted. Do not call or message them.
        </div>
      )}
      <div className="grid-2">
        {editing ? (
          <div className="stack">
            <LeadForm lead={lead} contacts={contacts} icps={icps} error={error} cancelHref={href} />
            <div className="danger-zone">
              <span>Delete this lead and all of its notes.</span>
              <form action={deleteLead}>
                <input type="hidden" name="id" value={lead.id} />
                <ConfirmButton
                  title="Delete this lead?"
                  message={`${lead.company} and all of its notes will be removed. You cannot undo this.`}
                  className="btn small quiet quiet-danger"
                >
                  Delete lead
                </ConfirmButton>
              </form>
            </div>
          </div>
        ) : (
          <div className="stack">
            <section className="panel lead-next" aria-label="Next step">
              <div>
                <div className="kicker">Next step</div>
                <div className="lead-next-step">{lead.next_step || <span className="unset">No next step yet</span>}</div>
              </div>
              <dl className="lead-next-meta">
                <div>
                  <dt>Due</dt>
                  <dd>
                    {lead.next_date ? <DueDate date={lead.next_date} today={today} /> : <span className="unset">Not set</span>}
                  </dd>
                </div>
                <div>
                  <dt>Last call</dt>
                  <dd>{lead.last_contacted ? formatDate(lead.last_contacted) : "Never"}</dd>
                </div>
              </dl>
            </section>

            {(lead.brief || signals.length > 0) && (
              <section className="panel" aria-labelledby={`prep-${lead.id}`}>
                <h2 id={`prep-${lead.id}`}>Call prep</h2>
                {lead.brief && <p className="lead-brief">{lead.brief}</p>}
                {signals.length > 0 && (
                  <div className={`icp-list good${lead.brief ? " after-brief" : ""}`}>
                    <h3>Buying signals</h3>
                    <ul>
                      {signals.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            <section className="panel" aria-labelledby={`details-${lead.id}`}>
              <div className="panel-head">
                <h2 id={`details-${lead.id}`}>Details</h2>
                <Link href={`${href}?edit=1`} className="btn small quiet" replace scroll={false}>
                  Edit
                </Link>
              </div>
              <dl className="field-grid">
                <Field label="Business phone">
                  {lead.phone && <a href={`tel:${lead.phone.replace(/[^0-9+]/g, "")}`}>{lead.phone}</a>}
                </Field>
                <Field label="Website">
                  {site && (
                    <a href={site} target="_blank" rel="noreferrer">
                      {domainOf(lead.website)}
                    </a>
                  )}
                </Field>
                <Field label="City">{lead.city}</Field>
                <Field label="Branches">{lead.branches}</Field>
                <Field label="ICP">
                  {lead.icp_name && <Link href={`/leads?icp=${lead.icp_id}`}>{lead.icp_name}</Link>}
                </Field>
                <Field label="Tier">{lead.tier}</Field>
                <Field label="Source">{lead.source}</Field>
                <Field label="Fit score">{lead.fit_score != null && `${lead.fit_score} of 100`}</Field>
                <Field label="Where the info came from">
                  {sourceLink && (
                    <a href={sourceLink} target="_blank" rel="noreferrer">
                      {domainOf(lead.source_url)}
                    </a>
                  )}
                </Field>
                <Field label="Added">{formatDate(lead.created_at)}</Field>
              </dl>
            </section>
          </div>
        )}
        <div className="stack">
          <section className="panel" aria-labelledby={`contact-${lead.id}`}>
            <h2 id={`contact-${lead.id}`}>Contact</h2>
            {lead.contact_name ? (
              <div className="lead-contact">
                <PersonChip name={lead.contact_name} sub={lead.contact_role} />
                {lead.contact_phone && (
                  <a href={`tel:${lead.contact_phone.replace(/[^0-9+]/g, "")}`} className="tabular">
                    {lead.contact_phone}
                  </a>
                )}
                {lead.contact_ref_id && (
                  <Link href={`/contacts/${lead.contact_ref_id}`} className="lead-contact-link">
                    Open contact
                  </Link>
                )}
                {lead.contact_matched && <p className="dim">Matched by company name. Not linked yet.</p>}
              </div>
            ) : (
              <p className="unset" style={{ margin: 0 }}>
                No contact yet.
              </p>
            )}
          </section>
          <Notes type="lead" id={lead.id} />
        </div>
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
