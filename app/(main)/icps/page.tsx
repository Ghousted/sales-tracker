import Link from "next/link";
import { DeleteIcpButton, IcpButton } from "@/components/Settings";
import { requireContext } from "@/lib/auth";
import { listIcps, type Icp } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata = { title: "ICPs" };

/** Splits a free-text field into short points: one per line, or one per sentence. */
function points(text: string | null): string[] {
  if (!text) return [];
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const parts = lines.length > 1 ? lines : text.split(/(?<=[.;])\s+(?=[A-Z0-9"(])/);
  return parts.map((p) => p.replace(/^[-*•]\s*/, "").replace(/[.;]\s*$/, "").trim()).filter(Boolean);
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="icp-fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function List({ title, items, tone }: { title: string; items: string[]; tone: "good" | "bad" }) {
  if (items.length === 0) return null;
  return (
    <section className={`icp-list ${tone}`}>
      <h3>{title}</h3>
      <ul>
        {items.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </section>
  );
}

function IcpRow({ icp }: { icp: Icp }) {
  const rate = icp.lead_count > 0 ? Math.round((icp.converted_count / icp.lead_count) * 100) : null;
  const terms = points(icp.search_terms?.replace(/,\s*/g, "\n") ?? null);
  const size = [icp.company_size, icp.min_branches != null ? `${icp.min_branches}+ branches` : null].filter(Boolean).join(", ");
  return (
    <article className={`icp${icp.active ? "" : " paused"}`}>
      <header className="icp-head">
        <div className="icp-title">
          <div className="icp-name">
            <h2>{icp.name}</h2>
            <span className={`badge ${icp.active ? "green" : "lost"}`}>{icp.active ? "Active" : "Paused"}</span>
          </div>
          {icp.summary && <p className="icp-summary">{icp.summary}</p>}
        </div>
        <div className="icp-side">
          <Link href={`/leads?icp=${icp.id}`} className="icp-stat">
            <strong>{icp.lead_count}</strong>
            <span>{icp.lead_count === 1 ? "lead" : "leads"}</span>
          </Link>
          <div className="icp-stat">
            <strong>{icp.converted_count}</strong>
            <span>converted{rate != null && icp.lead_count >= 3 ? ` (${rate}%)` : ""}</span>
          </div>
          <div className="icp-actions">
            <IcpButton icp={icp} label="Edit" className="btn small" />
            <DeleteIcpButton icp={icp} />
          </div>
        </div>
      </header>

      <dl className="icp-facts">
        {icp.industries && <Fact label="Industries">{icp.industries}</Fact>}
        {icp.locations && <Fact label="Locations">{icp.locations}</Fact>}
        {size && <Fact label="Size">{size}</Fact>}
        {icp.roles && <Fact label="People to reach">{icp.roles}</Fact>}
      </dl>

      {(icp.signals || icp.exclusions) && (
        <div className="icp-lists">
          <List title="Buying signals" items={points(icp.signals)} tone="good" />
          <List title="Not a fit when" items={points(icp.exclusions)} tone="bad" />
        </div>
      )}

      {terms.length > 0 && (
        <div className="icp-terms">
          <span className="icp-terms-label">Search terms</span>
          {terms.map((t) => (
            <span key={t} className="chip">{t}</span>
          ))}
        </div>
      )}
    </article>
  );
}

export default async function IcpsPage() {
  const { workspace } = await requireContext();
  const icps = await listIcps(workspace.id);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>ICPs</h1>
          <div className="crumb">Who {workspace.name} sells to. Agents search for companies that match an active ICP.</div>
        </div>
        <div className="actions">
          <IcpButton label="New ICP" />
        </div>
      </div>
      {icps.length === 0 ? (
        <div className="panel empty">
          <span className="serif">No ICPs yet</span>
          <span className="muted">Describe who you sell to. Agents then search for companies that match.</span>
        </div>
      ) : (
        <div className="icp-stack">
          {icps.map((icp) => (
            <IcpRow key={icp.id} icp={icp} />
          ))}
        </div>
      )}
    </>
  );
}
