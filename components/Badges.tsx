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
    <span className={late ? "overdue" : date === today ? "due-today" : ""} title={late ? "Overdue" : undefined}>
      {date === today ? "Today" : formatDate(date)}
      {late && <span className="visually-hidden"> (overdue)</span>}
    </span>
  );
}

/** Marks an email that an agent built from a pattern or guessed. Emails found on the site, or typed by a person, show nothing. */
export function EmailStatusTag({ status }: { status: string | null }) {
  if (status !== "pattern" && status !== "guess") return null;
  const title =
    status === "pattern"
      ? "Built from the email pattern on the company's site. Not verified."
      : "A common email pattern with no evidence. Not verified.";
  return (
    <span className="badge amber email-tag" title={title}>
      {status === "pattern" ? "Likely" : "Guess"}
    </span>
  );
}

/** The fit score as a short bar and a number. */
export function Fit({ score }: { score: number | null }) {
  if (score == null) return null;
  const tone = score >= 75 ? "high" : score >= 50 ? "mid" : "low";
  return (
    <span className={`fit ${tone}`} title={`Fit score ${score} of 100`}>
      <span className="fit-bar">
        <span style={{ width: `${Math.max(4, Math.min(100, score))}%` }} />
      </span>
      {score}
    </span>
  );
}
