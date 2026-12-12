import { NewDealButton } from "@/components/Forms";
import { DealsTable } from "@/components/Tables";
import { listContacts, listDeals } from "@/lib/data";
import { todayManila } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Deals" };

export default async function DealsPage() {
  const [deals, contacts] = await Promise.all([listDeals(), listContacts()]);
  return (
    <>
      <div className="page-head">
        <h1>Deals</h1>
        <NewDealButton contacts={contacts} />
      </div>
      <DealsTable deals={deals} today={todayManila()} />
    </>
  );
}
