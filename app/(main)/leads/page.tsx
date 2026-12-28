import { wsId } from "@/lib/auth";
import { LeadsTable } from "@/components/Tables";
import { listIcps, listLeads } from "@/lib/data";
import { todayManila } from "@/lib/format";
import { CALLABLE_STATUSES } from "@/lib/constants";
import { contactGaps, isGap } from "@/lib/gaps";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leads" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ icp?: string; gap?: string }> }) {
  const { icp, gap } = await searchParams;
  const ws = await wsId();
  const [leads, icps] = await Promise.all([listLeads(ws), listIcps(ws)]);
  const open = leads.filter((l) => (CALLABLE_STATUSES as readonly string[]).includes(l.status));
  const noContact = open.filter((l) => contactGaps(l).includes("contact")).length;
  const initialGap = gap && isGap(gap) ? gap : "";
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Leads</h1>
          {noContact > 0 && (
            <div className="page-sub">
              <Link href="/leads?gap=contact">
                {noContact} of {open.length} open leads have no contact
              </Link>
            </div>
          )}
        </div>
      </div>
      <LeadsTable
        key={initialGap}
        initialGap={initialGap}
        leads={leads}
        today={todayManila()}
        icps={icps.map((i) => ({ id: i.id, name: i.name }))}
        initialIcp={icp && /^\d+$/.test(icp) ? icp : ""}
      />
    </>
  );
}
