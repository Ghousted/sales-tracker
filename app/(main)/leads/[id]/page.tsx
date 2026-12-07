import Link from "next/link";
import { notFound } from "next/navigation";
import { convertLead, deleteLead } from "@/app/actions";
import ConfirmButton from "@/components/ConfirmButton";
import { LeadForm } from "@/components/Forms";
import Notes from "@/components/Notes";
import SubmitButton from "@/components/SubmitButton";
import { getLead, listContacts } from "@/lib/data";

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

  return (
    <>
      <div className="page-head">
        <div>
          <div className="crumb">
            <Link href="/leads">Leads</Link> / Lead
          </div>
          <h1>{lead.company}</h1>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {lead.deal_id ? (
            <Link href={`/deals/${lead.deal_id}`} className="btn">
              Open deal
            </Link>
          ) : (
            <form action={convertLead}>
              <input type="hidden" name="id" value={lead.id} />
              <SubmitButton pendingText="Converting...">Convert to deal</SubmitButton>
            </form>
          )}
          <form action={deleteLead}>
            <input type="hidden" name="id" value={lead.id} />
            <ConfirmButton message="Delete this lead and its notes?">Delete lead</ConfirmButton>
          </form>
        </div>
      </div>
      <div className="grid-2">
        <div>
          <LeadForm lead={lead} contacts={contacts} error={error} />
          {lead.contact_id && (
            <p className="crumb" style={{ marginTop: 8 }}>
              Contact <Link href={`/contacts/${lead.contact_id}`}>{lead.contact_name}</Link>
            </p>
          )}
        </div>
        <Notes type="lead" id={lead.id} />
      </div>
    </>
  );
}
