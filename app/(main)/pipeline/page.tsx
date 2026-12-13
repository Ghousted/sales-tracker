import { wsId } from "@/lib/auth";
import Board from "@/components/Board";
import PipelineChart from "@/components/PipelineChart";
import { listDeals } from "@/lib/data";
import { formatPeso, isOverdue, todayManila } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pipeline" };

export default async function PipelinePage() {
  const deals = await listDeals(await wsId());
  const today = todayManila();
  const open = deals.filter((d) => d.stage !== "Won" && d.stage !== "Lost");
  const won = deals.filter((d) => d.stage === "Won");
  const lost = deals.filter((d) => d.stage === "Lost");
  const sum = (arr: typeof deals) => arr.reduce((s, d) => s + Number(d.value || 0), 0);
  const decided = won.length + lost.length;
  const overdue = open.filter((d) => isOverdue(d.next_date, today)).length;
  const avg = open.length ? sum(open) / open.length : 0;

  return (
    <>
      <div className="page-head">
        <h1>Pipeline</h1>
      </div>
      <section className="stats" aria-label="Summary">
        <div className="stat accent">
          <div className="label">Open pipeline</div>
          <div className="value">{formatPeso(sum(open))}</div>
          <div className="hint">
            {open.length} open {open.length === 1 ? "deal" : "deals"}
            {open.length > 0 && <>, avg {formatPeso(avg)}</>}
          </div>
        </div>
        <div className="stat">
          <div className="label">Won</div>
          <div className="value">{formatPeso(sum(won))}</div>
          <div className="hint">
            {won.length} {won.length === 1 ? "deal" : "deals"}
          </div>
        </div>
        <div className="stat">
          <div className="label">Win rate</div>
          <div className="value">{decided ? `${Math.round((won.length / decided) * 100)}%` : "None yet"}</div>
          <div className="hint">
            {won.length} won, {lost.length} lost
          </div>
        </div>
        <div className={`stat${overdue ? " alert" : ""}`}>
          <div className="label">Overdue next steps</div>
          <div className="value">{overdue}</div>
          <div className="hint">{overdue ? "Follow up today" : "All on track"}</div>
        </div>
      </section>
      <PipelineChart
        today={today}
        deals={deals.map((d) => ({ created_at: d.created_at, updated_at: d.updated_at, value: d.value, stage: d.stage }))}
      />
      <Board deals={deals} today={today} />
    </>
  );
}
