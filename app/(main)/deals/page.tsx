import Link from "next/link";
import { DealsTable } from "@/components/Tables";
import { listDeals } from "@/lib/data";
import { todayManila } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function DealsPage() {
  const deals = await listDeals();
  return (
    <>
      <div className="page-head">
        <h1>Deals</h1>
        <Link href="/deals/new" className="btn primary">
          + New deal
        </Link>
      </div>
      <DealsTable deals={deals} today={todayManila()} />
    </>
  );
}
