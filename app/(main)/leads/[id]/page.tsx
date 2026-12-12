import Link from "next/link";
import { notFound } from "next/navigation";
import { convertLead, deleteLead } from "@/app/actions";
import ConfirmButton from "@/components/ConfirmButton";
import { LeadEditForm, LogCallButton } from "@/components/Forms";
import Notes from "@/components/Notes";
import SubmitButton from "@/components/SubmitButton";
import { getLead, listContacts } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { siteUrl } from "@/lib/links";

export const dynamic = "force-dynamic";

export default async function LeadPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const leadId = Number(id);
  if (!Number.isInteger(leadId)) notFound();
  const [lead, contacts] = await Promise.all([getLead(leadId), listContacts()]);
  if (!lead) notFound();
  const site = siteUrl(lead.website);
  const dnc = lead.status === "Do not contact";

  return (
    <>
      <div className="page-head">
        <div>
          <div className="crumb">
            <Link href="/leads">Leads</Link> / {lead.status}
          </div>
          <h1>{lead.company}</h1>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {!dnc && <LogCallButton lead={lead} className="btn" />}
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
          <form action={deleteLead}>
            <input type="hidden" name="id" value={lead.id} />
            <ConfirmButton message="Delete this lead and its notes?">Delete lead</ConfirmButton>
          </form>
        </div>
      </div>
      {dnc && <div className="alert">This company asked not to be contacted. Do not call or message them.</div>}
      <div className="grid-2">
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <section className="panel">
            <h2>At a glance</h2>
            <dl className="facts">
              <dt>Phone</dt>
              <dd>{lead.phone ? <a href={`tel:${lead.phone.replace(/[^0-9+]/g, "")}`}>{lead.phone}</a> : "-"}</dd>
              <dt>Website</dt>
              <dd>{site ? <a href={site} target="_blank" rel="noreferrer">{lead.website}</a> : "-"}</dd>
              <dt>Branches</dt>
              <dd>{lead.branches ?? "-"}{lead.city ? ` · ${lead.city}` : ""}</dd>
              <dt>Fit score</dt>
              <dd>{lead.fit_score ?? "-"}</dd>
              <dt>Last contacted</dt>
              <dd>{lead.last_contacted ? formatDate(lead.last_contacted) : "Never"}</dd>
              {lead.contact_id && (
                <>
                  <dt>Contact</dt>
                  <dd>
                    <Link href={`/contacts/${lead.contact_id}`}>{lead.contact_name}</Link>
                    {lead.contact_role ? `, ${lead.contact_role}` : ""}
                  </dd>
                </>
              )}
            </dl>
          </section>
          <LeadEditForm lead={lead} contacts={contacts} error={error} />
        </div>
        <Notes type="lead" id={lead.id} />
      </div>
    </>
  );
}
