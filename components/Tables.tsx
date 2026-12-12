"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DueDate, StageBadge, StatusBadge } from "@/components/Badges";
import { SearchIcon, SortIcon } from "@/components/Icons";
import { DEAL_STAGES, LEAD_STATUSES, TIERS } from "@/lib/constants";
import type { Contact, Deal, Lead } from "@/lib/data";
import { formatDate, formatPeso } from "@/lib/format";
import { useSort, type SortDir } from "@/components/useSort";

function matches(q: string, ...fields: (string | number | null | undefined)[]) {
  if (!q) return true;
  const needle = q.toLowerCase().trim();
  return fields.some((f) => f != null && String(f).toLowerCase().includes(needle));
}

/* ---------- shared bits ---------- */

function Search({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="search">
      <SearchIcon />
      <input
        type="search"
        data-search
        aria-label={label}
        placeholder={`${label}...`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            onChange("");
            e.currentTarget.blur();
          }
        }}
      />
      <span className="kbd" aria-hidden="true">
        /
      </span>
    </div>
  );
}

function Filter({
  value,
  onChange,
  all,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  all: string;
  options: readonly string[];
}) {
  return (
    <select aria-label={all} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{all}</option>
      {options.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  );
}

function Th<K extends string>({
  k,
  children,
  sortKey,
  dir,
  toggle,
  num,
}: {
  k: K;
  children: React.ReactNode;
  sortKey: string | number | symbol;
  dir: SortDir;
  toggle: (k: K) => void;
  num?: boolean;
}) {
  const active = sortKey === k;
  return (
    <th className={num ? "num" : undefined} aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : undefined}>
      <button type="button" onClick={() => toggle(k)}>
        {children}
        <SortIcon size={13} dir={active ? dir : undefined} />
      </button>
    </th>
  );
}

function Empty({ filtered, onClear, noun }: { filtered: boolean; onClear: () => void; noun: string }) {
  return (
    <div className="empty">
      {filtered ? (
        <>
          <span>No {noun} match these filters.</span>
          <button type="button" className="btn small" onClick={onClear}>
            Clear filters
          </button>
        </>
      ) : (
        <>
          <span className="serif">No {noun} yet</span>
          <button
            type="button"
            className="btn primary small"
            onClick={() => document.querySelector<HTMLButtonElement>("[data-new]")?.click()}
          >
            Add the first one
          </button>
        </>
      )}
    </div>
  );
}

function useRowNav() {
  const router = useRouter();
  return (href: string) => ({
    onClick: (e: React.MouseEvent) => {
      if ((e.target as HTMLElement).closest("a, button, select, input")) return;
      if (e.metaKey || e.ctrlKey) window.open(href, "_blank");
      else router.push(href);
    },
  });
}

/* ---------- deals ---------- */

export function DealsTable({ deals, today }: { deals: Deal[]; today: string }) {
  const row = useRowNav();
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
  const { sorted, toggle, key, dir } = useSort(filtered, "updated_at", "desc");
  const total = filtered.reduce((s, d) => s + Number(d.value || 0), 0);
  const isFiltered = !!(q || stage || tier);
  const clear = () => {
    setQ("");
    setStage("");
    setTier("");
  };
  const th = { sortKey: key, dir, toggle };

  return (
    <>
      <div className="toolbar">
        <Search value={q} onChange={setQ} label="Search deals" />
        <Filter value={stage} onChange={setStage} all="All stages" options={DEAL_STAGES} />
        <Filter value={tier} onChange={setTier} all="All tiers" options={TIERS} />
        {isFiltered && (
          <button type="button" className="btn quiet small clear" onClick={clear}>
            Clear
          </button>
        )}
        <span className="count" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "deal" : "deals"}, {formatPeso(total)}
        </span>
      </div>
      <div className="table-wrap">
        {sorted.length > 0 && (
          <table>
            <thead>
              <tr>
                <Th k="title" {...th}>Deal</Th>
                <Th k="company" {...th}>Company</Th>
                <Th k="stage" {...th}>Stage</Th>
                <Th k="deal_type" {...th}>Type</Th>
                <Th k="value" num {...th}>Value</Th>
                <Th k="tier" {...th}>Tier</Th>
                <Th k="source" {...th}>Source</Th>
                <Th k="next_step" {...th}>Next step</Th>
                <Th k="next_date" {...th}>Due</Th>
                <Th k="contact_name" {...th}>Contact</Th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((d) => (
                <tr key={d.id} {...row(`/deals/${d.id}`)}>
                  <td className="primary">
                    <Link href={`/deals/${d.id}`}>{d.title}</Link>
                  </td>
                  <td>{d.company}</td>
                  <td><StageBadge stage={d.stage} /></td>
                  <td className="muted">{d.deal_type}</td>
                  <td className="num">{formatPeso(d.value)}</td>
                  <td className="muted">{d.tier}</td>
                  <td className="muted">{d.source}</td>
                  <td className="wrap">{d.next_step || <span className="dim">None</span>}</td>
                  <td><DueDate date={d.next_date} today={today} /></td>
                  <td>{d.contact_name || <span className="dim">None</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {sorted.length === 0 && <Empty filtered={isFiltered} onClear={clear} noun="deals" />}
      </div>
    </>
  );
}

/* ---------- leads ---------- */

export function LeadsTable({ leads, today }: { leads: Lead[]; today: string }) {
  const row = useRowNav();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [tier, setTier] = useState("");
  const filtered = useMemo(
    () =>
      leads.filter(
        (l) =>
          (!status || l.status === status) &&
          (!tier || l.tier === tier) &&
          matches(q, l.company, l.contact_name, l.contact_phone, l.source, l.next_step)
      ),
    [leads, q, status, tier]
  );
  const { sorted, toggle, key, dir } = useSort(filtered, "created_at", "desc");
  const isFiltered = !!(q || status || tier);
  const clear = () => {
    setQ("");
    setStatus("");
    setTier("");
  };
  const th = { sortKey: key, dir, toggle };

  return (
    <>
      <div className="toolbar">
        <Search value={q} onChange={setQ} label="Search leads" />
        <Filter value={status} onChange={setStatus} all="All statuses" options={LEAD_STATUSES} />
        <Filter value={tier} onChange={setTier} all="All tiers" options={TIERS} />
        {isFiltered && (
          <button type="button" className="btn quiet small clear" onClick={clear}>
            Clear
          </button>
        )}
        <span className="count" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "lead" : "leads"}
        </span>
      </div>
      <div className="table-wrap">
        {sorted.length > 0 && (
          <table>
            <thead>
              <tr>
                <Th k="company" {...th}>Company</Th>
                <Th k="status" {...th}>Status</Th>
                <Th k="tier" {...th}>Tier</Th>
                <Th k="fit_score" num {...th}>Fit</Th>
                <Th k="branches" num {...th}>Branches</Th>
                <Th k="phone" {...th}>Phone</Th>
                <Th k="source" {...th}>Source</Th>
                <Th k="contact_name" {...th}>Contact</Th>
                <Th k="next_step" {...th}>Next step</Th>
                <Th k="next_date" {...th}>Due</Th>
                <Th k="created_at" {...th}>Added</Th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((l) => (
                <tr key={l.id} {...row(`/leads/${l.id}`)}>
                  <td className="primary">
                    <Link href={`/leads/${l.id}`}>{l.company}</Link>
                    {l.city && <span className="sub">{l.city}</span>}
                  </td>
                  <td><StatusBadge status={l.status} /></td>
                  <td className="muted">{l.tier}</td>
                  <td className="num">{l.fit_score ?? ""}</td>
                  <td className="num">{l.branches ?? ""}</td>
                  <td>{l.phone ? <a href={`tel:${l.phone.replace(/[^0-9+]/g, "")}`}>{l.phone}</a> : <span className="dim">None</span>}</td>
                  <td className="muted">{l.source}</td>
                  <td>
                    {l.contact_name ? (
                      <span title={l.contact_matched ? "Matched by company name" : undefined}>
                        {l.contact_name}
                        {l.contact_matched && <span className="dim"> *</span>}
                      </span>
                    ) : (
                      <span className="dim">None</span>
                    )}
                    {(l.contact_role || l.contact_phone) && (
                      <span className="sub">{[l.contact_role, l.contact_phone].filter(Boolean).join(" · ")}</span>
                    )}
                  </td>
                  <td className="wrap">{l.next_step || <span className="dim">None</span>}</td>
                  <td><DueDate date={l.next_date} today={today} /></td>
                  <td className="muted">{formatDate(l.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {sorted.length === 0 && <Empty filtered={isFiltered} onClear={clear} noun="leads" />}
      </div>
    </>
  );
}

/* ---------- contacts ---------- */

export function ContactsTable({ contacts }: { contacts: Contact[] }) {
  const row = useRowNav();
  const [q, setQ] = useState("");
  const filtered = useMemo(
    () => contacts.filter((c) => matches(q, c.name, c.company, c.role, c.email, c.phone)),
    [contacts, q]
  );
  const { sorted, toggle, key, dir } = useSort(filtered, "name", "asc");
  const th = { sortKey: key, dir, toggle };

  return (
    <>
      <div className="toolbar">
        <Search value={q} onChange={setQ} label="Search contacts" />
        {q && (
          <button type="button" className="btn quiet small clear" onClick={() => setQ("")}>
            Clear
          </button>
        )}
        <span className="count" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "contact" : "contacts"}
        </span>
      </div>
      <div className="table-wrap">
        {sorted.length > 0 && (
          <table>
            <thead>
              <tr>
                <Th k="name" {...th}>Name</Th>
                <Th k="role" {...th}>Role</Th>
                <Th k="company" {...th}>Company</Th>
                <Th k="email" {...th}>Email</Th>
                <Th k="phone" {...th}>Phone</Th>
                <Th k="channel" {...th}>Channel</Th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((c) => (
                <tr key={c.id} {...row(`/contacts/${c.id}`)}>
                  <td className="primary">
                    <Link href={`/contacts/${c.id}`}>{c.name}</Link>
                  </td>
                  <td className="muted">{c.role}</td>
                  <td>{c.company}</td>
                  <td>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : <span className="dim">None</span>}</td>
                  <td>{c.phone ? <a href={`tel:${c.phone}`}>{c.phone}</a> : <span className="dim">None</span>}</td>
                  <td className="muted">{c.channel}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {sorted.length === 0 && <Empty filtered={!!q} onClear={() => setQ("")} noun="contacts" />}
      </div>
    </>
  );
}
