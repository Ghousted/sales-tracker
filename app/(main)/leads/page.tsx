import { wsId } from "@/lib/auth";
import { LeadsTable } from "@/components/Tables";
import { listIcps, listLeads } from "@/lib/data";
import { todayManila } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leads" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ icp?: string }> }) {
  const { icp } = await searchParams;
  const ws = await wsId();
  const [leads, icps] = await Promise.all([listLeads(ws), listIcps(ws)]);
  return (
    <>
      <div className="page-head">
        <h1>Leads</h1>
      </div>
      <LeadsTable
        leads={leads}
        today={todayManila()}
        icps={icps.map((i) => ({ id: i.id, name: i.name }))}
        initialIcp={icp && /^\d+$/.test(icp) ? icp : ""}
      />
    </>
  );
}
