import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteContact } from "@/app/actions";
import ConfirmButton from "@/components/ConfirmButton";
import { ContactEditForm } from "@/components/Forms";
import Notes from "@/components/Notes";
import { dealsForContact, getContact, leadsForContact } from "@/lib/data";
import { formatPeso } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ContactPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const contactId = Number(id);
  if (!Number.isInteger(contactId)) notFound();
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
            <Link href="/contacts">Contacts</Link> / {contact.company ?? "Contact"}
          </div>
          <h1>{contact.name}</h1>
        </div>
        <form action={deleteContact}>
          <input type="hidden" name="id" value={contact.id} />
          <ConfirmButton message="Delete this contact? Linked deals and leads are kept.">
            Delete contact
          </ConfirmButton>
        </form>
      </div>
      <div className="grid-2">
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <ContactEditForm contact={contact} error={error} />
          <section className="panel">
            <h2>Linked deals and leads</h2>
            {deals.length === 0 && leads.length === 0 && <div className="empty">Nothing linked yet.</div>}
            <ul className="list-plain">
              {deals.map((d) => (
                <li key={`d${d.id}`}>
                  <Link href={`/deals/${d.id}`}>{d.title}</Link>
                  <span className="crumb">
                    Deal · {d.stage} · {formatPeso(d.value)}
                  </span>
                </li>
              ))}
              {leads.map((l) => (
                <li key={`l${l.id}`}>
                  <Link href={`/leads/${l.id}`}>{l.company}</Link>
                  <span className="crumb">Lead · {l.status}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <Notes type="contact" id={contact.id} />
      </div>
    </>
  );
}
