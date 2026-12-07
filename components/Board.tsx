"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { moveDeal } from "@/app/actions";
import { DEAL_STAGES } from "@/lib/constants";
import type { Deal } from "@/lib/data";
import { formatDate, formatPeso, isOverdue } from "@/lib/format";

export default function Board({ deals, today }: { deals: Deal[]; today: string }) {
  const [items, setItems] = useState(deals);
  const [dragId, setDragId] = useState<number | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  useEffect(() => setItems(deals), [deals]);

  function move(id: number, stage: string) {
    const prev = items;
    const current = prev.find((d) => d.id === id);
    if (!current || current.stage === stage) return;
    setItems(prev.map((d) => (d.id === id ? { ...d, stage } : d)));
    setError(null);
    startTransition(async () => {
      try {
        const res = await moveDeal(id, stage);
        if (!res?.ok) throw new Error("rejected");
      } catch {
        setItems(prev);
        setError("Could not move that deal. Please try again.");
      }
    });
  }

  return (
    <>
      {error && <div className="alert">{error}</div>}
      <div className="board">
        {DEAL_STAGES.map((stage) => {
          const col = items.filter((d) => d.stage === stage);
          const total = col.reduce((s, d) => s + Number(d.value || 0), 0);
          return (
            <section
              key={stage}
              className={`column${over === stage ? " drop" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                if (over !== stage) setOver(stage);
              }}
              onDragLeave={() => setOver((o) => (o === stage ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const id = Number(e.dataTransfer.getData("text/plain"));
                if (id) move(id, stage);
              }}
            >
              <div className="column-head">
                <span className="name">{stage}</span>
                <span className="meta">
                  {col.length} · {formatPeso(total)}
                </span>
              </div>
              {col.map((d) => (
                <article
                  key={d.id}
                  className={`card${dragId === d.id ? " dragging" : ""}`}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", String(d.id));
                    e.dataTransfer.effectAllowed = "move";
                    setDragId(d.id);
                  }}
                  onDragEnd={() => setDragId(null)}
                >
                  <Link href={`/deals/${d.id}`} className="title" draggable={false}>
                    {d.title}
                  </Link>
                  {d.company && d.company !== d.title && <div className="sub">{d.company}</div>}
                  <div className="row">
                    <strong>{formatPeso(d.value)}</strong>
                    {d.tier?.startsWith("Tier 1") && <span className="badge accent">Healthcare</span>}
                  </div>
                  {(d.next_step || d.next_date) && (
                    <div className="sub" style={{ marginTop: 6 }}>
                      {d.next_step}
                      {d.next_date && (
                        <span className={isOverdue(d.next_date, today) ? "overdue" : ""}>
                          {d.next_step ? " · " : ""}
                          {formatDate(d.next_date)}
                        </span>
                      )}
                    </div>
                  )}
                  <div className="row">
                    <select
                      aria-label="Move to stage"
                      value={d.stage}
                      onChange={(e) => move(d.id, e.target.value)}
                    >
                      {DEAL_STAGES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </article>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
