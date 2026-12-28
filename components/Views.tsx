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
import { formatDate, formatPeso, timeAgo, todayManila } from "@/lib/format";
import { plural, points } from "@/lib/text";
import { PersonChip, Tile } from "@/components/Avatar";
import { siteUrl } from "@/lib/links";
import { LogCallButton } from "@/components/ActionDialog";
import { callContact } from "@/lib/gaps";
import StageTrack from "@/components/StageTrack";

/** "reyessantos.ph" from "https://www.reyessantos.ph/about". */
function domainOf(url: string | null): string {
  if (!url) return "";
  return url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
}

function telHref(phone: string) {
  return `tel:${phone.replace(/[^0-9+]/g, "")}`;
}

/** The contact for a lead or a deal, in the side column. */
function ContactPanel({
  id,
  name,
  role,
  phone,
  email,
  emailStatus,
  contactId,
  matched,
}: {
  id: string;
  name: string | null;
  role: string | null;
  phone: string | null;
  email?: string | null;
  emailStatus?: string | null;
  contactId: number | null;
  matched?: boolean;
}) {
  return (
    <section className="panel" aria-labelledby={id}>
      <h2 id={id}>Contact</h2>
      {name ? (
        <div className="lead-contact">
          <PersonChip name={name} sub={role} />
          {phone && (
            <a href={telHref(phone)} className="tabular">
              {phone}
            </a>
          )}
          {email && (
            <span className="lead-contact-email">
              <a href={`mailto:${email}`}>{email}</a>
              <EmailStatusTag status={emailStatus ?? null} />
            </span>
          )}
          {contactId && (
            <Link href={`/contacts/${contactId}`} className="lead-contact-link">
              Open contact
            </Link>
          )}
          {matched && <p className="dim">Matched by company name. Not linked yet.</p>}
        </div>
      ) : (
        <p className="unset" style={{ margin: 0 }}>
          No contact yet.
        </p>
      )}
    </section>
  );
}

/** The Delete control. It shows only in Edit mode, below the form. */
function DangerZone({
  action,
  id,
  text,
  title,
  message,
  label,
}: {
  action: (fd: FormData) => Promise<void>;
  id: number;
  text: string;
  title: string;
  message: string;
  label: string;
}) {
  return (
    <div className="danger-zone">
      <span>{text}</span>
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <ConfirmButton title={title} message={message} className="btn small quiet quiet-danger">
          {label}
        </ConfirmButton>
      </form>
    </div>
  );
}

function EditLink({ href, small }: { href: string; small?: boolean }) {
  return (
    <Link href={`${href}?edit=1`} className={small ? "btn small quiet" : "btn"} replace scroll={false}>
      Edit
    </Link>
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

export async function DealView({ id, error, edit }: { id: string; error?: string; edit?: boolean }) {
  const dealId = parseId(id);
  const ws = await wsId();
  const [deal, contacts] = await Promise.all([getDeal(ws, dealId), listContacts(ws)]);
  if (!deal) notFound();
  const editing = edit || !!error;
  const href = `/deals/${deal.id}`;
  const today = todayManila();
  const closed = deal.stage === "Won" || deal.stage === "Lost";

  return (
    <>
      <div className="page-head">
        <div className="record-head">
          <Tile name={deal.company || deal.title} />
          <div className="record-title">
            <h1>{deal.title}</h1>
            <div className="record-meta">
              <StageBadge stage={deal.stage} />
              <span className="record-value tabular">{formatPeso(deal.value)}</span>
              {deal.company && deal.company !== deal.title && <span>{deal.company}</span>}
              <span>Edited {timeAgo(deal.updated_at)}</span>
            </div>
          </div>
        </div>
        {!editing && (
          <div className="actions">
            {deal.contact_phone && (
              <a href={telHref(deal.contact_phone)} className="btn">
                Call {deal.contact_phone}
              </a>
            )}
            {deal.lead_id && (
              <Link href={`/leads/${deal.lead_id}`} className="btn">
                Open lead
              </Link>
            )}
            <EditLink href={href} />
          </div>
        )}
      </div>
      {!editing && (
        <section className="panel stage-panel" aria-label="Stage">
          <StageTrack id={deal.id} stage={deal.stage} />
        </section>
      )}
      <div className="grid-2">
        {editing ? (
          <div className="stack">
            <DealForm deal={deal} contacts={contacts} error={error} cancelHref={href} />
            <DangerZone
              action={deleteDeal}
              id={deal.id}
              text="Delete this deal and all of its notes."
              title="Delete this deal?"
              message={`"${deal.title}" and all of its notes will be removed. You cannot undo this.`}
              label="Delete deal"
            />
          </div>
        ) : (
          <div className="stack">
            {!closed && (
              <section className="panel lead-next" aria-label="Next step">
                <div>
                  <div className="kicker">Next step</div>
                  <div className="lead-next-step">{deal.next_step || <span className="unset">No next step yet</span>}</div>
                </div>
                <dl className="lead-next-meta">
                  <div>
                    <dt>Due</dt>
                    <dd>{deal.next_date ? <DueDate date={deal.next_date} today={today} /> : <span className="unset">Not set</span>}</dd>
                  </div>
                  <div>
                    <dt>Expected close</dt>
                    <dd>{deal.expected_close ? formatDate(deal.expected_close) : <span className="unset">Not set</span>}</dd>
                  </div>
                </dl>
              </section>
            )}
            <section className="panel" aria-labelledby={`deal-details-${deal.id}`}>
              <div className="panel-head">
                <h2 id={`deal-details-${deal.id}`}>Details</h2>
                <EditLink href={href} small />
              </div>
              <dl className="field-grid">
                <Field label="Company">{deal.company}</Field>
                <Field label="Value">{deal.value ? formatPeso(deal.value) : null}</Field>
                <Field label="Deal type">{deal.deal_type}</Field>
                <Field label="Expected close">{deal.expected_close && formatDate(deal.expected_close)}</Field>
                <Field label="Tier">{deal.tier}</Field>
                <Field label="Source">{deal.source}</Field>
                <Field label="Created">{formatDate(deal.created_at)}</Field>
                <Field label="Original lead">
                  {deal.lead_id && <Link href={`/leads/${deal.lead_id}`}>Open lead</Link>}
                </Field>
              </dl>
            </section>
          </div>
        )}
        <div className="stack">
          <ContactPanel
            id={`deal-contact-${deal.id}`}
            name={deal.contact_name}
            role={deal.contact_role}
            phone={deal.contact_phone}
            email={deal.contact_email}
            emailStatus={deal.contact_email_status}
            contactId={deal.contact_id}
          />
          <Notes type="deal" id={deal.id} />
        </div>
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
              <a href={telHref(lead.phone)} className="btn">
                Call {lead.phone}
              </a>
            )}
            {!dnc && lead.status !== "Converted" && <LogCallButton leadId={lead.id} company={lead.company} contact={callContact(lead)} className="btn" />}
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
            <EditLink href={href} />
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
            <DangerZone
              action={deleteLead}
              id={lead.id}
              text="Delete this lead and all of its notes."
              title="Delete this lead?"
              message={`${lead.company} and all of its notes will be removed. You cannot undo this.`}
              label="Delete lead"
            />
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
                <EditLink href={href} small />
              </div>
              <dl className="field-grid">
                <Field label="Business phone">
                  {lead.phone && <a href={telHref(lead.phone)}>{lead.phone}</a>}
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
          <ContactPanel
            id={`contact-${lead.id}`}
            name={lead.contact_name}
            role={lead.contact_role}
            phone={lead.contact_phone}
            email={lead.contact_email}
            emailStatus={lead.contact_email_status}
            contactId={lead.contact_ref_id}
            matched={lead.contact_matched}
          />
          <Notes type="lead" id={lead.id} />
        </div>
      </div>
    </>
  );
}

export async function ContactView({ id, error, edit }: { id: string; error?: string; edit?: boolean }) {
  const contactId = parseId(id);
  const ws = await wsId();
  const [contact, deals, leads] = await Promise.all([
    getContact(ws, contactId),
    dealsForContact(ws, contactId),
    leadsForContact(ws, contactId),
  ]);
  if (!contact) notFound();
  const editing = edit || !!error;
  const href = `/contacts/${contact.id}`;
  const linkedin = siteUrl(contact.linkedin);

  return (
    <>
      <div className="page-head">
        <div className="record-head">
          <Tile name={contact.name} />
          <div className="record-title">
            <h1>{contact.name}</h1>
            {(contact.role || contact.company) && (
              <div className="record-meta">
                <span>{[contact.role, contact.company].filter(Boolean).join(" at ")}</span>
              </div>
            )}
          </div>
        </div>
        {!editing && (
          <div className="actions">
            {contact.phone && (
              <a href={telHref(contact.phone)} className="btn">
                Call {contact.phone}
              </a>
            )}
            {contact.email && (
              <a href={`mailto:${contact.email}`} className="btn">
                Email
              </a>
            )}
            {linkedin && (
              <a href={linkedin} target="_blank" rel="noreferrer" className="btn">
                LinkedIn
              </a>
            )}
            <EditLink href={href} />
          </div>
        )}
      </div>
      <div className="grid-2">
        <div className="stack">
          {editing ? (
            <>
              <ContactForm contact={contact} error={error} cancelHref={href} />
              <DangerZone
                action={deleteContact}
                id={contact.id}
                text="Delete this contact. Linked deals and leads stay."
                title="Delete this contact?"
                message={`${contact.name} will be removed. Linked deals and leads stay.`}
                label="Delete contact"
              />
            </>
          ) : (
            <section className="panel" aria-labelledby="contact-details">
              <div className="panel-head">
                <h2 id="contact-details">Details</h2>
                <EditLink href={href} small />
              </div>
              <dl className="field-grid">
                <Field label="Email">
                  {contact.email && (
                    <span className="lead-contact-email">
                      <a href={`mailto:${contact.email}`}>{contact.email}</a>
                      <EmailStatusTag status={contact.email_status} />
                    </span>
                  )}
                </Field>
                <Field label="Phone">{contact.phone && <a href={telHref(contact.phone)}>{contact.phone}</a>}</Field>
                <Field label="Role">{contact.role}</Field>
                <Field label="Company">{contact.company}</Field>
                <Field label="Preferred channel">{contact.channel}</Field>
                <Field label="LinkedIn">
                  {linkedin && (
                    <a href={linkedin} target="_blank" rel="noreferrer">
                      {domainOf(contact.linkedin)}
                    </a>
                  )}
                </Field>
                <Field label="Added">{formatDate(contact.created_at)}</Field>
              </dl>
            </section>
          )}
          <section className="panel" aria-labelledby="linked-title">
            <h2 id="linked-title">
              Deals and leads {deals.length + leads.length > 0 && <span className="count-chip">{deals.length + leads.length}</span>}
            </h2>
            {deals.length === 0 && leads.length === 0 ? (
              <p className="unset" style={{ margin: 0 }}>
                Nothing linked yet.
              </p>
            ) : (
              <ul className="linked-list">
                {deals.map((d) => (
                  <li key={`d${d.id}`}>
                    <span className="linked-kind">Deal</span>
                    <Link href={`/deals/${d.id}`}>{d.title}</Link>
                    <span className="linked-end">
                      <span className="muted tabular">{formatPeso(d.value)}</span>
                      <StageBadge stage={d.stage} />
                    </span>
                  </li>
                ))}
                {leads.map((l) => (
                  <li key={`l${l.id}`}>
                    <span className="linked-kind">Lead</span>
                    <Link href={`/leads/${l.id}`}>{l.company}</Link>
                    <span className="linked-end">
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
