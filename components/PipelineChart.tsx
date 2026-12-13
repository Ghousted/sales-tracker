"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatPeso } from "@/lib/format";

export type ChartDeal = { created_at: string; updated_at: string; value: number | null; stage: string };

const RANGES = [
  { key: "d", label: "Days" },
  { key: "m", label: "Months" },
  { key: "y", label: "Years" },
] as const;
type Range = (typeof RANGES)[number]["key"];

const SERIES = [
  { key: "added", label: "New deals", color: "#2f7fbf" },
  { key: "won", label: "Won", color: "#d0692b" },
] as const;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const manila = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" });

/** A Postgres timestamp as a YYYY-MM-DD date in Manila time. */
function day(ts: string): string {
  const d = new Date(ts.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00"));
  return Number.isNaN(d.getTime()) ? ts.slice(0, 10) : manila.format(d);
}

function buckets(range: Range, today: string, first: string): { key: string; label: string }[] {
  const [ty, tm, td] = today.split("-").map(Number);
  const out: { key: string; label: string }[] = [];
  if (range === "d") {
    for (let i = 29; i >= 0; i--) {
      const d = new Date(Date.UTC(ty, tm - 1, td - i));
      const key = d.toISOString().slice(0, 10);
      out.push({ key, label: `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}` });
    }
  } else if (range === "m") {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(Date.UTC(ty, tm - 1 - i, 1));
      out.push({ key: d.toISOString().slice(0, 7), label: `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}` });
    }
  } else {
    const fy = Math.min(Number(first.slice(0, 4)) || ty, ty - 1);
    for (let y = fy; y <= ty; y++) out.push({ key: String(y), label: String(y) });
  }
  return out;
}

const H = 220;
const PAD = { top: 12, right: 12, bottom: 26, left: 56 };

function short(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
  return String(Math.round(n));
}

function niceMax(v: number) {
  if (v <= 0) return 1000;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= v) ?? 10 * p;
}

/** Value of new deals and won deals over time. */
export default function PipelineChart({ deals, today }: { deals: ChartDeal[]; today: string }) {
  const [range, setRange] = useState<Range>("m");
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { rows, max } = useMemo(() => {
    const len = range === "d" ? 10 : range === "m" ? 7 : 4;
    const first = deals.reduce((m, d) => (day(d.created_at) < m ? day(d.created_at) : m), today);
    const bs = buckets(range, today, first);
    const idx = new Map(bs.map((b, i) => [b.key, i]));
    const rows = bs.map((b) => ({ ...b, added: 0, won: 0 }));
    for (const d of deals) {
      const v = Number(d.value || 0);
      const a = idx.get(day(d.created_at).slice(0, len));
      if (a != null) rows[a].added += v;
      if (d.stage === "Won") {
        const w = idx.get(day(d.updated_at).slice(0, len));
        if (w != null) rows[w].won += v;
      }
    }
    return { rows, max: niceMax(Math.max(...rows.map((r) => Math.max(r.added, r.won)))) };
  }, [deals, range, today]);

  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (rows.length > 1 ? (i / (rows.length - 1)) * iw : iw / 2);
  const y = (v: number) => PAD.top + ih - (v / max) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const every = Math.ceil(rows.length / Math.max(3, Math.floor(iw / 80)));
  const empty = rows.every((r) => r.added === 0 && r.won === 0);

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    const i = Math.round(((px - PAD.left) / iw) * (rows.length - 1));
    setHover(Math.max(0, Math.min(rows.length - 1, i)));
  }

  const h = hover != null ? rows[hover] : null;

  return (
    <section className="panel chart-card" aria-label="Pipeline over time">
      <div className="chart-head">
        <div>
          <h2>Deal value over time</h2>
          <div className="legend">
            {SERIES.map((s) => (
              <span key={s.key}>
                <i style={{ background: s.color }} />
                {s.label}
              </span>
            ))}
          </div>
        </div>
        <div className="seg" role="group" aria-label="Range">
          {RANGES.map((r) => (
            <button key={r.key} type="button" aria-pressed={range === r.key} onClick={() => setRange(r.key)}>
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <div className="chart" ref={box}>
        <svg
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`New deals and won deals by ${range === "d" ? "day" : range === "m" ? "month" : "year"}`}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line className="grid-line" x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
              <text className="axis" x={PAD.left - 10} y={y(t) + 4} textAnchor="end">
                {short(t)}
              </text>
            </g>
          ))}
          {rows.map((r, i) =>
            i % every === 0 || i === rows.length - 1 ? (
              <text key={r.key} className="axis" x={x(i)} y={H - 6} textAnchor="middle">
                {r.label}
              </text>
            ) : null
          )}
          {h && hover != null && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + ih} stroke="#d4d4d9" />}
          {SERIES.map((s) => (
            <polyline
              key={s.key}
              fill="none"
              stroke={s.color}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              points={rows.map((r, i) => `${x(i)},${y(r[s.key])}`).join(" ")}
            />
          ))}
        </svg>
        {h && hover != null && (
          <>
            {SERIES.map((s) => (
              <span
                key={s.key}
                className="dot"
                style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(h[s.key]) / H) * 100}%`, background: s.color }}
              />
            ))}
            <div className="tip" style={{ left: `${Math.min(85, Math.max(15, (x(hover) / W) * 100))}%` }}>
              <div className="when">{h.label}</div>
              {SERIES.map((s) => (
                <div key={s.key} className="row" style={{ borderColor: s.color }}>
                  <span>{s.label}</span>
                  <b>{formatPeso(h[s.key])}</b>
                </div>
              ))}
            </div>
          </>
        )}
        {empty && <div className="chart-empty">No deals in this range</div>}
      </div>
    </section>
  );
}
