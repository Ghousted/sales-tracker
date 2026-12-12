import { ContactsTable } from "@/components/Tables";
import { listContacts } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Contacts" };

export default async function ContactsPage() {
  const contacts = await listContacts();
  return (
    <>
      <div className="page-head">
        <h1>Contacts</h1>
      </div>
      <ContactsTable contacts={contacts} />
    </>
  );
}
