import Link from "next/link";
import { DeleteIcpButton, IcpButton } from "@/components/Settings";
import { requireContext } from "@/lib/auth";
import { listIcps } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata = { title: "ICPs" };

const FIELDS = [
  ["industries", "Industries"],
  ["locations", "Locations"],
  ["company_size", "Size"],
  ["roles", "Reach"],
  ["signals", "Signals"],
  ["exclusions", "Not a fit"],
] as const;

export default async function IcpsPage() {
  const { workspace } = await requireContext();
  const icps = await listIcps(workspace.id);
  return (
    <>
      <div className="page-head">
        <div>
          <div className="crumb">Ideal customer profiles for {workspace.name}. AI agents use them to find leads.</div>
          <h1>ICPs</h1>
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
        <div className="icp-grid">
          {icps.map((icp) => (
            <article key={icp.id} className={`panel icp-card${icp.active ? "" : " inactive"}`}>
              <div>
                <h2>{icp.name}</h2>
                {!icp.active && <span className="badge lost">Paused</span>}
              </div>
              {icp.summary && <p className="muted" style={{ margin: 0 }}>{icp.summary}</p>}
              <dl className="facts">
                {FIELDS.filter(([k]) => icp[k]).map(([k, label]) => (
                  <span key={k} style={{ display: "contents" }}>
                    <dt>{label}</dt>
                    <dd>{icp[k]}</dd>
                  </span>
                ))}
                {icp.min_branches != null && (
                  <>
                    <dt>Branches</dt>
                    <dd>{icp.min_branches}+</dd>
                  </>
                )}
              </dl>
              <div className="card-foot">
                <Link href={`/leads?icp=${icp.id}`} className="muted">
                  {icp.lead_count} {icp.lead_count === 1 ? "lead" : "leads"}
                </Link>
                <div className="actions">
                  <IcpButton icp={icp} label="Edit" className="btn small quiet" />
                  <DeleteIcpButton icp={icp} />
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
