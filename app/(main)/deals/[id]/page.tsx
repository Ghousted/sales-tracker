import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteDeal } from "@/app/actions";
import ConfirmButton from "@/components/ConfirmButton";
import { DealEditForm } from "@/components/Forms";
import Notes from "@/components/Notes";
import { getDeal, listContacts } from "@/lib/data";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function DealPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const dealId = Number(id);
  if (!Number.isInteger(dealId)) notFound();
  const [deal, contacts] = await Promise.all([getDeal(dealId), listContacts()]);
  if (!deal) notFound();

  return (
    <>
      <div className="page-head">
        <div>
          <div className="crumb">
            <Link href="/deals">Deals</Link> / {deal.company ?? "Deal"}
          </div>
          <h1>{deal.title}</h1>
        </div>
        <form action={deleteDeal}>
          <input type="hidden" name="id" value={deal.id} />
          <ConfirmButton message="Delete this deal and its notes?">Delete deal</ConfirmButton>
        </form>
      </div>
      <div className="grid-2">
        <div>
          <DealEditForm deal={deal} contacts={contacts} error={error} />
          <p className="crumb" style={{ marginTop: 8 }}>
            Created {formatDateTime(deal.created_at)} · Updated {formatDateTime(deal.updated_at)}
            {deal.lead_id && (
              <>
                {" "}· From <Link href={`/leads/${deal.lead_id}`}>lead</Link>
              </>
            )}
            {deal.contact_id && (
              <>
                {" "}· Contact <Link href={`/contacts/${deal.contact_id}`}>{deal.contact_name}</Link>
              </>
            )}
          </p>
        </div>
        <Notes type="deal" id={deal.id} />
      </div>
    </>
  );
}
