import { formatDate, isOverdue } from "@/lib/format";

export function StageBadge({ stage }: { stage: string }) {
  const cls = stage === "Won" ? "won" : stage === "Lost" ? "lost" : "";
  return <span className={`badge ${cls}`}>{stage}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const cls = status === "Converted" ? "won" : status === "Not a fit" || status === "Do not contact" ? "lost" : "";
  return <span className={`badge ${cls}`}>{status}</span>;
}

export function DueDate({ date, today }: { date: string | null; today: string }) {
  if (!date) return <span className="dim">None</span>;
  const late = isOverdue(date, today);
  return (
    <span className={late ? "overdue" : ""} title={late ? "Overdue" : undefined}>
      {formatDate(date)}
      {late && <span className="visually-hidden"> (overdue)</span>}
    </span>
  );
}
