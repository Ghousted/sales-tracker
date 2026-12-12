import Link from "next/link";
import { notFound } from "next/navigation";
import { convertLead, deleteContact, deleteDeal, deleteLead } from "@/app/actions";
import ConfirmButton from "@/components/ConfirmButton";
import { ContactEditForm, DealEditForm, LeadEditForm, LogCallButton } from "@/components/Forms";
import Notes from "@/components/Notes";
import SubmitButton from "@/components/SubmitButton";
import { StageBadge, StatusBadge } from "@/components/Badges";
import { dealsForContact, getContact, getDeal, getLead, leadsForContact, listContacts } from "@/lib/data";
import { formatDate, formatDateTime, formatPeso } from "@/lib/format";
import { siteUrl } from "@/lib/links";

function parseId(id: string): number {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) notFound();
  return n;
}

function tel(phone: string) {
  return `tel:${phone.replace(/[^0-9+]/g, "")}`;
}

/* ---------- deal ---------- */

export async function DealView({ id, error }: { id: string; error?: string }) {
  const dealId = parseId(id);
  const [deal, contacts] = await Promise.all([getDeal(dealId), listContacts()]);
  if (!deal) notFound();

  return (
    <>
      <div className="page-head">
        <div>
          <div className="crumb">
            <Link href="/deals">Deals</Link>
            <span aria-hidden="true">/</span>
            <StageBadge stage={deal.stage} />
            <span className="tabular">{formatPeso(deal.value)}</span>
          </div>
          <h1>{deal.title}</h1>
        </div>
        <div className="actions">
          <form action={deleteDeal}>
            <input type="hidden" name="id" value={deal.id} />
            <ConfirmButton message="Delete this deal?" detail={`"${deal.title}" and its notes will be removed. You cannot undo this.`}>
              Delete
            </ConfirmButton>
          </form>
        </div>
      </div>
      <div className="grid-2">
        <div>
          <DealEditForm deal={deal} contacts={contacts} error={error} />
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

/* ---------- lead ---------- */

export async function LeadView({ id, error }: { id: string; error?: string }) {
  const leadId = parseId(id);
  const [lead, contacts] = await Promise.all([getLead(leadId), listContacts()]);
  if (!lead) notFound();
  const site = siteUrl(lead.website);
  const dnc = lead.status === "Do not contact";

  return (
    <>
      <div className="page-head">
        <div>
          <div className="crumb">
            <Link href="/leads">Leads</Link>
            <span aria-hidden="true">/</span>
            <StatusBadge status={lead.status} />
            {lead.tier && <span>{lead.tier}</span>}
          </div>
          <h1>{lead.company}</h1>
        </div>
        <div className="actions">
          <form action={deleteLead}>
            <input type="hidden" name="id" value={lead.id} />
            <ConfirmButton message="Delete this lead?" detail={`${lead.company} and its notes will be removed. You cannot undo this.`}>
              Delete
            </ConfirmButton>
          </form>
          {lead.deal_id ? (
            <Link href={`/deals/${lead.deal_id}`} className="btn">
              Open deal
            </Link>
          ) : (
            !dnc && (
              <form action={convertLead}>
                <input type="hidden" name="id" value={lead.id} />
                <SubmitButton className="btn" pendingText="Converting...">
                  Convert to deal
                </SubmitButton>
              </form>
            )
          )}
          {!dnc && <LogCallButton lead={lead} />}
        </div>
      </div>
      {dnc && (
        <div className="alert" role="alert">
          This company asked not to be contacted. Do not call or message them.
        </div>
      )}
      <div className="grid-2">
        <div className="stack">
          <section className="panel" aria-labelledby="glance-title">
            <h2 id="glance-title">At a glance</h2>
            <dl className="facts">
              <dt>Phone</dt>
              <dd>{lead.phone ? <a href={tel(lead.phone)}>{lead.phone}</a> : <span className="dim">None</span>}</dd>
              <dt>Contact</dt>
              <dd>
                {lead.contact_ref_id ? (
                  <>
                    <Link href={`/contacts/${lead.contact_ref_id}`}>{lead.contact_name}</Link>
                    {lead.contact_role ? `, ${lead.contact_role}` : ""}
                    {lead.contact_phone && (
                      <>
                        {" · "}
                        <a href={tel(lead.contact_phone)}>{lead.contact_phone}</a>
                      </>
                    )}
                    {lead.contact_matched && <div className="matched">Matched by company name. Not linked yet.</div>}
                  </>
                ) : (
                  <span className="dim">None</span>
                )}
              </dd>
              <dt>Website</dt>
              <dd>
                {site ? (
                  <a href={site} target="_blank" rel="noreferrer">
                    {lead.website}
                  </a>
                ) : (
                  <span className="dim">None</span>
                )}
              </dd>
              <dt>Branches</dt>
              <dd>
                {lead.branches ?? <span className="dim">Unknown</span>}
                {lead.city ? ` · ${lead.city}` : ""}
              </dd>
              <dt>Fit score</dt>
              <dd>{lead.fit_score ?? <span className="dim">None</span>}</dd>
              <dt>Last contacted</dt>
              <dd>{lead.last_contacted ? formatDate(lead.last_contacted) : "Never"}</dd>
              {lead.source && (
                <>
                  <dt>Source</dt>
                  <dd>{lead.source}</dd>
                </>
              )}
            </dl>
          </section>
          {(lead.signals || lead.brief) && (
            <section className="why-fit" aria-label="Why a fit">
              {lead.signals && (
                <>
                  <h2>Why a fit</h2>
                  <p>{lead.signals}</p>
                </>
              )}
              {lead.brief && (
                <>
                  <h2>Brief</h2>
                  <p>{lead.brief}</p>
                </>
              )}
            </section>
          )}
          <LeadEditForm lead={lead} contacts={contacts} error={error} />
        </div>
        <Notes type="lead" id={lead.id} />
      </div>
    </>
  );
}

/* ---------- contact ---------- */

export async function ContactView({ id, error }: { id: string; error?: string }) {
  const contactId = parseId(id);
  const [contact, deals, leads] = await Promise.all([
    getContact(contactId),
    dealsForContact(contactId),
    leadsForContact(contactId),
  ]);
  if (!contact) notFound();

  return (
    <>
      <div className="page-head">
        <div>
          <div className="crumb">
            <Link href="/contacts">Contacts</Link>
            {(contact.role || contact.company) && (
              <>
                <span aria-hidden="true">/</span>
                <span>{[contact.role, contact.company].filter(Boolean).join(", ")}</span>
              </>
            )}
          </div>
          <h1>{contact.name}</h1>
        </div>
        <div className="actions">
          {contact.email && (
            <a href={`mailto:${contact.email}`} className="btn">
              Email
            </a>
          )}
          {contact.phone && (
            <a href={tel(contact.phone)} className="btn">
              Call
            </a>
          )}
          <form action={deleteContact}>
            <input type="hidden" name="id" value={contact.id} />
            <ConfirmButton message="Delete this contact?" detail={`${contact.name} will be removed. Linked deals and leads stay.`}>
              Delete
            </ConfirmButton>
          </form>
        </div>
      </div>
      <div className="grid-2">
        <div className="stack">
          <ContactEditForm contact={contact} error={error} />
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
