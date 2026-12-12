import { LeadsTable } from "@/components/Tables";
import { listLeads } from "@/lib/data";
import { todayManila } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leads" };

export default async function LeadsPage() {
  const leads = await listLeads();
  return (
    <>
      <div className="page-head">
        <h1>Leads</h1>
      </div>
      <LeadsTable leads={leads} today={todayManila()} />
    </>
  );
}
