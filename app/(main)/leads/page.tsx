import { NewLeadButton } from "@/components/Forms";
import { LeadsTable } from "@/components/Tables";
import { listContacts, listLeads } from "@/lib/data";
import { todayManila } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leads" };

export default async function LeadsPage() {
  const [leads, contacts] = await Promise.all([listLeads(), listContacts()]);
  return (
    <>
      <div className="page-head">
        <h1>Leads</h1>
        <NewLeadButton contacts={contacts} />
      </div>
      <LeadsTable leads={leads} today={todayManila()} />
    </>
  );
}
