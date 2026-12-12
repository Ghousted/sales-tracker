"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { moveDeal } from "@/app/actions";
import { PlusIcon } from "@/components/Icons";
import { DEAL_STAGES } from "@/lib/constants";
import type { Deal } from "@/lib/data";
import { formatDate, formatPeso, isOverdue } from "@/lib/format";

export default function Board({ deals, today }: { deals: Deal[]; today: string }) {
  const [items, setItems] = useState(deals);
  const [dragId, setDragId] = useState<number | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [, startTransition] = useTransition();

  useEffect(() => setItems(deals), [deals]);

  function move(id: number, stage: string) {
    const prev = items;
    const current = prev.find((d) => d.id === id);
    if (!current || current.stage === stage) return;
    setItems(prev.map((d) => (d.id === id ? { ...d, stage } : d)));
    setError(null);
    setAnnounce(`${current.title} moved to ${stage}.`);
    startTransition(async () => {
      try {
        const res = await moveDeal(id, stage);
        if (!res?.ok) throw new Error("rejected");
      } catch {
        setItems(prev);
        setError(`Could not move "${current.title}". Please try again.`);
      }
    });
  }

  return (
    <>
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      <div className="visually-hidden" aria-live="polite">
        {announce}
      </div>
      <div className="board">
        {DEAL_STAGES.map((stage) => {
          const col = items.filter((d) => d.stage === stage);
          const total = col.reduce((s, d) => s + Number(d.value || 0), 0);
          return (
            <section
              key={stage}
              aria-label={`${stage}, ${col.length} deals`}
              className={`column${over === stage ? " drop" : ""}${stage === "Won" ? " won-col" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (over !== stage) setOver(stage);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((o) => (o === stage ? null : o));
              }}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const id = Number(e.dataTransfer.getData("text/plain"));
                if (id) move(id, stage);
              }}
            >
              <header className="column-head">
                <div className="top">
                  <span className="name">{stage}</span>
                  <span className="count">{col.length}</span>
                </div>
                <span className="total">{formatPeso(total)}</span>
              </header>

              {col.length === 0 && <div className="column-empty">No deals</div>}

              {col.map((d) => {
                const late = d.next_date && isOverdue(d.next_date, today) && stage !== "Won" && stage !== "Lost";
                return (
                  <article
                    key={d.id}
                    className={`card${dragId === d.id ? " dragging" : ""}`}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", String(d.id));
                      e.dataTransfer.effectAllowed = "move";
                      setDragId(d.id);
                    }}
                    onDragEnd={() => {
                      setDragId(null);
                      setOver(null);
                    }}
                  >
                    <Link href={`/deals/${d.id}`} className="title" draggable={false}>
                      {d.title}
                    </Link>
                    {d.company && d.company !== d.title && <div className="sub">{d.company}</div>}
                    <div className="value">{formatPeso(d.value)}</div>
                    {(d.next_step || d.next_date) && (
                      <div className="next">
                        {d.next_step && <span>{d.next_step}</span>}
                        {d.next_date && (
                          <span className={late ? "overdue" : ""}>
                            {late ? "Overdue, " : "Due "}
                            {formatDate(d.next_date)}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="foot">
                      <select
                        aria-label={`Stage for ${d.title}`}
                        value={d.stage}
                        onChange={(e) => move(d.id, e.target.value)}
                      >
                        {DEAL_STAGES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      {d.tier?.startsWith("Tier 1") && <span className="tag">Healthcare</span>}
                    </div>
                  </article>
                );
              })}

              {stage !== "Won" && stage !== "Lost" && (
                <Link href={`/deals/new?stage=${encodeURIComponent(stage)}`} className="column-add">
                  <PlusIcon size={14} />
                  Add deal
                </Link>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
