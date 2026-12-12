import Board from "@/components/Board";
import { NewDealButton } from "@/components/Forms";
import { listContacts, listDeals } from "@/lib/data";
import { formatPeso, isOverdue, todayManila } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function PipelinePage() {
  const [deals, contacts] = await Promise.all([listDeals(), listContacts()]);
  const today = todayManila();
  const open = deals.filter((d) => d.stage !== "Won" && d.stage !== "Lost");
  const won = deals.filter((d) => d.stage === "Won");
  const lost = deals.filter((d) => d.stage === "Lost");
  const sum = (arr: typeof deals) => arr.reduce((s, d) => s + Number(d.value || 0), 0);
  const decided = won.length + lost.length;
  const overdue = open.filter((d) => isOverdue(d.next_date, today)).length;

  return (
    <>
      <div className="page-head">
        <h1>Pipeline</h1>
        <NewDealButton contacts={contacts} />
      </div>
      <div className="stats">
        <div className="stat">
          <div className="label">Open pipeline</div>
          <div className="value">{formatPeso(sum(open))}</div>
        </div>
        <div className="stat">
          <div className="label">Open deals</div>
          <div className="value">{open.length}</div>
        </div>
        <div className="stat">
          <div className="label">Won</div>
          <div className="value">{formatPeso(sum(won))}</div>
        </div>
        <div className="stat">
          <div className="label">Win rate</div>
          <div className="value">{decided ? `${Math.round((won.length / decided) * 100)}%` : "-"}</div>
        </div>
        <div className="stat">
          <div className="label">Overdue next steps</div>
          <div className="value" style={overdue ? { color: "var(--danger)" } : undefined}>
            {overdue}
          </div>
        </div>
      </div>
      <Board deals={deals} today={today} />
    </>
  );
}
