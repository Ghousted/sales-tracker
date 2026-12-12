"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DEAL_STAGES, LEAD_STATUSES, TIERS } from "@/lib/constants";
import type { Contact, Deal, Lead } from "@/lib/data";
import { formatDate, formatPeso, isOverdue } from "@/lib/format";
import { useSort } from "@/components/useSort";

function matches(q: string, ...fields: (string | number | null | undefined)[]) {
  if (!q) return true;
  const needle = q.toLowerCase();
  return fields.some((f) => f != null && String(f).toLowerCase().includes(needle));
}

function stageBadge(stage: string) {
  const cls = stage === "Won" ? "won" : stage === "Lost" ? "lost" : "";
  return <span className={`badge ${cls}`}>{stage}</span>;
}

function DueDate({ date, today }: { date: string | null; today: string }) {
  if (!date) return null;
  return <span className={isOverdue(date, today) ? "overdue" : ""}>{formatDate(date)}</span>;
}

/* ---------- deals ---------- */

export function DealsTable({ deals, today }: { deals: Deal[]; today: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("");
  const [tier, setTier] = useState("");
  const filtered = useMemo(
    () =>
      deals.filter(
        (d) =>
          (!stage || d.stage === stage) &&
          (!tier || d.tier === tier) &&
          matches(q, d.title, d.company, d.contact_name, d.next_step, d.source)
      ),
    [deals, q, stage, tier]
  );
  const { sorted, toggle, arrow } = useSort(filtered, "updated_at", "desc");
  const total = filtered.reduce((s, d) => s + Number(d.value || 0), 0);

  return (
    <>
      <div className="toolbar">
        <input placeholder="Search deals..." value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={stage} onChange={(e) => setStage(e.target.value)}>
          <option value="">All stages</option>
          {DEAL_STAGES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select value={tier} onChange={(e) => setTier(e.target.value)}>
          <option value="">All tiers</option>
          {TIERS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <span className="badge" style={{ alignSelf: "center" }}>
          {filtered.length} deals · {formatPeso(total)}
        </span>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th onClick={() => toggle("title")}>Deal{arrow("title")}</th>
              <th onClick={() => toggle("company")}>Company{arrow("company")}</th>
              <th onClick={() => toggle("stage")}>Stage{arrow("stage")}</th>
              <th onClick={() => toggle("deal_type")}>Type{arrow("deal_type")}</th>
              <th className="num" onClick={() => toggle("value")}>Value{arrow("value")}</th>
              <th onClick={() => toggle("tier")}>Tier{arrow("tier")}</th>
              <th onClick={() => toggle("source")}>Source{arrow("source")}</th>
              <th onClick={() => toggle("next_step")}>Next step{arrow("next_step")}</th>
              <th onClick={() => toggle("next_date")}>Due{arrow("next_date")}</th>
              <th onClick={() => toggle("contact_name")}>Contact{arrow("contact_name")}</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((d) => (
              <tr key={d.id} onClick={() => router.push(`/deals/${d.id}`)} style={{ cursor: "pointer" }}>
                <td><strong>{d.title}</strong></td>
                <td>{d.company}</td>
                <td>{stageBadge(d.stage)}</td>
                <td>{d.deal_type}</td>
                <td className="num">{formatPeso(d.value)}</td>
                <td>{d.tier}</td>
                <td>{d.source}</td>
                <td className="wrap">{d.next_step}</td>
                <td><DueDate date={d.next_date} today={today} /></td>
                <td>{d.contact_name}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {sorted.length === 0 && <div className="empty">No deals match.</div>}
      </div>
    </>
  );
}

/* ---------- leads ---------- */

export function LeadsTable({ leads, today }: { leads: Lead[]; today: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [tier, setTier] = useState("");
  const filtered = useMemo(
    () =>
      leads.filter(
        (l) =>
          (!status || l.status === status) &&
          (!tier || l.tier === tier) &&
          matches(q, l.company, l.contact_name, l.source, l.next_step, l.city, l.phone, l.website)
      ),
    [leads, q, status, tier]
  );
  const { sorted, toggle, arrow } = useSort(filtered, "created_at", "desc");

  return (
    <>
      <div className="toolbar">
        <input placeholder="Search leads..." value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select value={tier} onChange={(e) => setTier(e.target.value)}>
          <option value="">All tiers</option>
          {TIERS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <span className="badge" style={{ alignSelf: "center" }}>
          {filtered.length} leads
        </span>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th onClick={() => toggle("company")}>Company{arrow("company")}</th>
              <th onClick={() => toggle("status")}>Status{arrow("status")}</th>
              <th onClick={() => toggle("tier")}>Tier{arrow("tier")}</th>
              <th className="num" onClick={() => toggle("fit_score")}>Fit{arrow("fit_score")}</th>
              <th className="num" onClick={() => toggle("branches")}>Branches{arrow("branches")}</th>
              <th onClick={() => toggle("phone")}>Phone{arrow("phone")}</th>
              <th onClick={() => toggle("source")}>Source{arrow("source")}</th>
              <th onClick={() => toggle("contact_name")}>Contact{arrow("contact_name")}</th>
              <th onClick={() => toggle("next_step")}>Next step{arrow("next_step")}</th>
              <th onClick={() => toggle("next_date")}>Due{arrow("next_date")}</th>
              <th onClick={() => toggle("created_at")}>Added{arrow("created_at")}</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((l) => (
              <tr key={l.id} onClick={() => router.push(`/leads/${l.id}`)} style={{ cursor: "pointer" }}>
                <td><strong>{l.company}</strong></td>
                <td>
                  <span className={`badge ${l.status === "Converted" ? "won" : l.status === "Not a fit" || l.status === "Do not contact" ? "lost" : ""}`}>
                    {l.status}
                  </span>
                </td>
                <td>{l.tier}</td>
                <td className="num">{l.fit_score ?? ""}</td>
                <td className="num">{l.branches ?? ""}</td>
                <td>{l.phone}</td>
                <td>{l.source}</td>
                <td>{l.contact_name}</td>
                <td className="wrap">{l.next_step}</td>
                <td><DueDate date={l.next_date} today={today} /></td>
                <td>{formatDate(l.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {sorted.length === 0 && <div className="empty">No leads match.</div>}
      </div>
    </>
  );
}

/* ---------- contacts ---------- */

export function ContactsTable({ contacts }: { contacts: Contact[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const filtered = useMemo(
    () => contacts.filter((c) => matches(q, c.name, c.company, c.role, c.email, c.phone)),
    [contacts, q]
  );
  const { sorted, toggle, arrow } = useSort(filtered, "name", "asc");

  return (
    <>
      <div className="toolbar">
        <input placeholder="Search contacts..." value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="badge" style={{ alignSelf: "center" }}>
          {filtered.length} contacts
        </span>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th onClick={() => toggle("name")}>Name{arrow("name")}</th>
              <th onClick={() => toggle("role")}>Role{arrow("role")}</th>
              <th onClick={() => toggle("company")}>Company{arrow("company")}</th>
              <th onClick={() => toggle("email")}>Email{arrow("email")}</th>
              <th onClick={() => toggle("phone")}>Phone{arrow("phone")}</th>
              <th onClick={() => toggle("channel")}>Channel{arrow("channel")}</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((c) => (
              <tr key={c.id} onClick={() => router.push(`/contacts/${c.id}`)} style={{ cursor: "pointer" }}>
                <td><strong>{c.name}</strong></td>
                <td>{c.role}</td>
                <td>{c.company}</td>
                <td>{c.email}</td>
                <td>{c.phone}</td>
                <td>{c.channel}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {sorted.length === 0 && <div className="empty">No contacts match.</div>}
      </div>
    </>
  );
}
