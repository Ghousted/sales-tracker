import Link from "next/link";
import { ContactsTable } from "@/components/Tables";
import { listContacts } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function ContactsPage() {
  const contacts = await listContacts();
  return (
    <>
      <div className="page-head">
        <h1>Contacts</h1>
        <Link href="/contacts/new" className="btn primary">
          + New contact
        </Link>
      </div>
      <ContactsTable contacts={contacts} />
    </>
  );
}
