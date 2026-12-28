"use client";

import { useFormStatus } from "react-dom";
import { moveDealStage } from "@/app/actions";
import { OPEN_STAGES } from "@/lib/constants";

/**
 * The deal stages as a track. Click a stage, or Won or Lost, to move the deal.
 * Each stage is its own small form with a hidden stage field, so the move does not depend on the clicked button's value.
 */
export default function StageTrack({ id, stage }: { id: number; stage: string }) {
  const current = OPEN_STAGES.indexOf(stage as never);
  const closed = stage === "Won" || stage === "Lost";

  return (
    <div className={`stage-track${closed ? ` is-${stage.toLowerCase()}` : ""}`}>
      <ol>
        {OPEN_STAGES.map((s, i) => {
          const state = stage === "Won" || i < current ? "done" : i === current ? "current" : "todo";
          return (
            <li key={s} className={state}>
              <MoveForm id={id} stage={s} active={s === stage}>
                {(pending) => (
                  <>
                    <span className={`bar${pending ? " is-pending" : ""}`} aria-hidden="true" />
                    <span className="name">{s}</span>
                  </>
                )}
              </MoveForm>
            </li>
          );
        })}
      </ol>
      <div className="stage-now" aria-hidden="true">
        {closed ? stage : `${stage} · step ${current + 1} of ${OPEN_STAGES.length}`}
      </div>
      <div className="stage-close">
        {(["Won", "Lost"] as const).map((s) => (
          <MoveForm key={s} id={id} stage={s} active={s === stage} className={`btn small${s === stage ? ` is-on ${s.toLowerCase()}` : ""}`}>
            {(pending) => (pending ? "Saving..." : s)}
          </MoveForm>
        ))}
      </div>
    </div>
  );
}

function MoveForm({
  id,
  stage,
  active,
  className,
  children,
}: {
  id: number;
  stage: string;
  active: boolean;
  className?: string;
  children: (pending: boolean) => React.ReactNode;
}) {
  return (
    <form action={moveDealStage}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="stage" value={stage} />
      <MoveButton label={stage} active={active} className={className}>
        {children}
      </MoveButton>
    </form>
  );
}

function MoveButton({
  label,
  active,
  className,
  children,
}: {
  label: string;
  active: boolean;
  className?: string;
  children: (pending: boolean) => React.ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      aria-label={label}
      aria-current={active ? "step" : undefined}
      aria-pressed={className ? active : undefined}
      disabled={active || pending}
    >
      {children(pending)}
    </button>
  );
}
