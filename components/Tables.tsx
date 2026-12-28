"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DueDate, EmailStatusTag, Fit, StageBadge, StatusBadge } from "@/components/Badges";
import Avatar, { PersonChip } from "@/components/Avatar";
import { DownloadIcon, SearchIcon, SortIcon, TableIcon } from "@/components/Icons";
import { CALLABLE_STATUSES, DEAL_STAGES, LEAD_STATUSES, TIERS } from "@/lib/constants";
import { contactGaps, type ContactGap } from "@/lib/gaps";
import type { Contact, Deal, Lead } from "@/lib/data";
import { formatPeso } from "@/lib/format";
import { useSort, type SortDir } from "@/components/useSort";

function matches(q: string, ...fields: (string | number | null | undefined)[]) {
  if (!q) return true;
  const needle = q.toLowerCase().trim();
  return fields.some((f) => f != null && String(f).toLowerCase().includes(needle));
}

/* ---------- shared bits ---------- */

function ViewName({ children }: { children: React.ReactNode }) {
  return (
    <span className="view-name">
      <TableIcon size={16} />
      {children}
    </span>
  );
}

type Cell = string | number | null | undefined;

/** Saves the rows on screen as a CSV file. */
function ExportButton({ name, head, rows }: { name: string; head: string[]; rows: Cell[][] }) {
  function save() {
    const esc = (v: Cell) => {
      let t = v == null ? "" : String(v);
      if (typeof v === "string" && /^([=@\t\r]|[+-](?![\d\s(]))/.test(t)) t = "'" + t;
      return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    const csv = [head, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <button type="button" className="btn small" onClick={save} disabled={rows.length === 0}>
      <DownloadIcon size={15} />
      Export
    </button>
  );
}

function ContactCell({ name }: { name: string | null }) {
  return name ? <PersonChip name={name} /> : null;
}

/** The next step with its due date under it. Overdue dates turn red. */
function NextStep({ step, date, today }: { step: string | null; date: string | null; today: string }) {
  if (!step && !date) return null;
  return (
    <>
      {step && <span className="clamp-2">{step}</span>}
      {date && (
        <span className="sub">
          <DueDate date={date} today={today} />
        </span>
      )}
    </>
  );
}

/** A fit score from 0 to 100 as a number with a short bar. */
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
  hide,
}: {
  k: K;
  children: React.ReactNode;
  sortKey: string | number | symbol;
  dir: SortDir;
  toggle: (k: K) => void;
  num?: boolean;
  /** Hidden when the table is narrow. The cells in this column need the m-hide class too. */
  hide?: boolean;
}) {
  const active = sortKey === k;
  const cls = [num ? "num" : "", hide ? "m-hide" : ""].filter(Boolean).join(" ");
  return (
    <th className={cls || undefined} aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : undefined}>
      <button type="button" onClick={() => toggle(k)}>
        {children}
        <SortIcon size={13} dir={active ? dir : undefined} />
      </button>
    </th>
  );
}

function Empty({ filtered, onClear, noun, newHref }: { filtered: boolean; onClear: () => void; noun: string; newHref: string }) {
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
          <Link href={newHref} className="btn primary small">
            Add the first one
          </Link>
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

function closedRank(stage: string) {
  return stage === "Won" ? 1 : stage === "Lost" ? 2 : 0;
}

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
  // stage_order sorts stages in pipeline order, not by name.
  const rows = useMemo(() => filtered.map((d) => ({ ...d, stage_order: DEAL_STAGES.indexOf(d.stage as never) })), [filtered]);
  const { sorted: bySort, toggle, key, dir } = useSort(rows, "updated_at", "desc");
  // With the default sort, open deals come first, then won, then lost.
  const sorted = useMemo(
    () => (key === "updated_at" ? [...bySort].sort((a, b) => closedRank(a.stage) - closedRank(b.stage)) : bySort),
    [bySort, key]
  );
  const total = filtered.reduce((s, d) => s + Number(d.value || 0), 0);
  const openValue = filtered.filter((d) => closedRank(d.stage) === 0).reduce((s, d) => s + Number(d.value || 0), 0);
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
        <ViewName>All deals</ViewName>
        <Search value={q} onChange={setQ} label="Search deals" />
        <Filter value={stage} onChange={setStage} all="All stages" options={DEAL_STAGES} />
        <Filter value={tier} onChange={setTier} all="All tiers" options={TIERS} />
        {isFiltered && (
          <button type="button" className="btn quiet small clear" onClick={clear}>
            Clear
          </button>
        )}
        <span className="tools-end">
        <span className="count" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "deal" : "deals"} · {stage ? formatPeso(total) : `${formatPeso(openValue)} open`}
        </span>
        <ExportButton
          name="deals"
          head={["Deal", "Company", "Stage", "Value", "Next step", "Due", "Contact", "Source", "Tier"]}
          rows={sorted.map((d) => [d.title, d.company, d.stage, d.value, d.next_step, d.next_date, d.contact_name, d.source, d.tier])}
        />
        </span>
      </div>
      <div className="table-wrap">
        {sorted.length > 0 && (
          <table>
            <thead>
              <tr>
                <Th k="title" {...th}>Deal</Th>
                <Th k="stage_order" {...th}>Stage</Th>
                <Th k="value" num {...th}>Value</Th>
                <Th k="next_date" {...th}>Next step</Th>
                <Th k="contact_name" hide {...th}>Contact</Th>
                <Th k="source" hide {...th}>Source</Th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((d) => (
                <tr key={d.id} className={d.stage === "Lost" ? "row-closed" : undefined} {...row(`/deals/${d.id}`)}>
                  <td className="primary">
                    <Link href={`/deals/${d.id}`}>{d.title}</Link>
                    {d.company && d.company !== d.title && <span className="sub">{d.company}</span>}
                  </td>
                  <td className="nw m-side"><StageBadge stage={d.stage} /></td>
                  <td className="num nw m-side2">{formatPeso(d.value)}</td>
                  <td className="step"><NextStep step={d.next_step} date={d.next_date} today={today} /></td>
                  <td className="nw m-hide"><ContactCell name={d.contact_name} /></td>
                  <td className="nw m-hide muted">{d.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {sorted.length === 0 && <Empty filtered={isFiltered} onClear={clear} noun="deals" newHref="/deals/new" />}
      </div>
    </>
  );
}

/* ---------- leads ---------- */

export function LeadsTable({
  leads,
  today,
  icps = [],
  initialIcp = "",
  initialGap = "",
}: {
  leads: Lead[];
  today: string;
  icps?: { id: number; name: string }[];
  initialIcp?: string;
  initialGap?: ContactGap | "";
}) {
  const row = useRowNav();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [tier, setTier] = useState("");
  const [icp, setIcp] = useState(initialIcp);
  const [gap, setGap] = useState<ContactGap | "">(initialGap);
  const filtered = useMemo(
    () =>
      leads.filter(
        (l) =>
          (!status || l.status === status) &&
          (!tier || l.tier === tier) &&
          (!icp || String(l.icp_id ?? "") === icp) &&
          (!gap || ((CALLABLE_STATUSES as readonly string[]).includes(l.status) && contactGaps(l).includes(gap))) &&
          matches(q, l.icp_name, l.company, l.contact_name, l.contact_phone, l.phone, l.city, l.website, l.source, l.next_step)
      ),
    [leads, q, status, tier, icp, gap]
  );
  const { sorted, toggle, key, dir } = useSort(filtered, "created_at", "desc");
  const isFiltered = !!(q || status || tier || icp || gap);
  const clear = () => {
    setQ("");
    setStatus("");
    setTier("");
    setIcp("");
    setGap("");
  };
  const th = { sortKey: key, dir, toggle };

  return (
    <>
      <div className="toolbar">
        <ViewName>All leads</ViewName>
        <Search value={q} onChange={setQ} label="Search leads" />
        <Filter value={status} onChange={setStatus} all="All statuses" options={LEAD_STATUSES} />
        <Filter value={tier} onChange={setTier} all="All tiers" options={TIERS} />
        {icps.length > 0 && (
          <select aria-label="All ICPs" value={icp} onChange={(e) => setIcp(e.target.value)}>
            <option value="">All ICPs</option>
            {icps.map((i) => (
              <option key={i.id} value={String(i.id)}>
                {i.name}
              </option>
            ))}
          </select>
        )}
        <select aria-label="Contact info" value={gap} onChange={(e) => setGap(e.target.value as ContactGap | "")}>
          <option value="">Any contact info</option>
          <option value="contact">Needs a contact</option>
          <option value="email">Needs an email</option>
          <option value="phone">Needs a phone</option>
        </select>
        {isFiltered && (
          <button type="button" className="btn quiet small clear" onClick={clear}>
            Clear
          </button>
        )}
        <span className="tools-end">
        <span className="count" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "lead" : "leads"}
        </span>
        <ExportButton
          name="leads"
          head={["Company", "Status", "Tier", "Next step", "Due", "Contact", "Phone", "City", "Website", "Branches", "Source", "ICP", "Added"]}
          rows={sorted.map((l) => [
            l.company, l.status, l.tier, l.next_step, l.next_date, l.contact_name, l.contact_phone || l.phone,
            l.city, l.website, l.branches, l.source, l.icp_name, String(l.created_at ?? "").slice(0, 10),
          ])}
        />
        </span>
      </div>
      <div className="table-wrap">
        {sorted.length > 0 && (
          <table>
            <thead>
              <tr>
                <Th k="company" {...th}>Company</Th>
                <Th k="status" {...th}>Status</Th>
                <Th k="fit_score" num {...th}>Fit</Th>
                <Th k="next_date" {...th}>Next step</Th>
                <Th k="contact_name" {...th}>Contact</Th>
                <Th k="icp_name" hide {...th}>ICP and source</Th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((l) => (
                <tr key={l.id} {...row(`/leads/${l.id}`)}>
                  <td className="primary">
                    <Link href={`/leads/${l.id}`}>{l.company}</Link>
                    {(l.city || l.branches) && (
                      <span className="sub">
                        {[l.city, l.branches ? `${l.branches} ${l.branches === 1 ? "branch" : "branches"}` : null].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </td>
                  <td className="nw m-side"><StatusBadge status={l.status} /></td>
                  <td className="num nw m-side2"><Fit score={l.fit_score} /></td>
                  <td className="step"><NextStep step={l.next_step} date={l.next_date} today={today} /></td>
                  <td className="contact">
                    {l.contact_name ? <PersonChip name={l.contact_name} /> : <span className="unset">No contact</span>}
                    {l.contact_matched && <span className="dim" title="Matched by company name. Not linked yet."> *</span>}
                    {(l.contact_phone || l.phone) && (
                      <a className="sub" href={`tel:${(l.contact_phone || l.phone || "").replace(/[^0-9+]/g, "")}`} onClick={(e) => e.stopPropagation()}>
                        {l.contact_phone || l.phone}
                      </a>
                    )}
                  </td>
                  <td className="icp-cell m-hide">
                    {l.icp_name && <span className="clamp-2">{l.icp_name}</span>}
                    {l.source && <span className="sub">{l.source}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {sorted.length === 0 && <Empty filtered={isFiltered} onClear={clear} noun="leads" newHref="/leads/new" />}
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
        <ViewName>All contacts</ViewName>
        <Search value={q} onChange={setQ} label="Search contacts" />
        {q && (
          <button type="button" className="btn quiet small clear" onClick={() => setQ("")}>
            Clear
          </button>
        )}
        <span className="tools-end">
        <span className="count" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "contact" : "contacts"}
        </span>
        <ExportButton
          name="contacts"
          head={["Name", "Role", "Company", "Email", "Phone", "Prefers"]}
          rows={sorted.map((c) => [c.name, c.role, c.company, c.email, c.phone, c.channel])}
        />
        </span>
      </div>
      <div className="table-wrap">
        {sorted.length > 0 && (
          <table>
            <thead>
              <tr>
                <Th k="name" {...th}>Name</Th>
                <Th k="company" {...th}>Company</Th>
                <Th k="email" {...th}>Email</Th>
                <Th k="phone" {...th}>Phone</Th>
                <Th k="channel" hide {...th}>Prefers</Th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((c) => (
                <tr key={c.id} {...row(`/contacts/${c.id}`)}>
                  <td className="primary person">
                    <span className="name-cell">
                      <Avatar name={c.name} size={28} />
                      <span>
                        <Link href={`/contacts/${c.id}`}>{c.name}</Link>
                        {c.role && <span className="sub">{c.role}</span>}
                      </span>
                    </span>
                  </td>
                  <td className="company">{c.company}</td>
                  <td className="email">
                    {c.email && (
                      <>
                        <a href={`mailto:${c.email}`}>{c.email}</a>
                        <EmailStatusTag status={c.email_status} />
                      </>
                    )}
                  </td>
                  <td className="nw">{c.phone && <a href={`tel:${c.phone}`}>{c.phone}</a>}</td>
                  <td className="muted nw m-hide">{c.channel}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {sorted.length === 0 && <Empty filtered={!!q} onClear={() => setQ("")} noun="contacts" newHref="/contacts/new" />}
      </div>
    </>
  );
}
