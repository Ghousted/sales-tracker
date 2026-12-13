import { DeleteWorkspaceButton, WorkspaceButton } from "@/components/Settings";
import { requireContext } from "@/lib/auth";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Companies" };

export default async function WorkspacesPage() {
  const { workspace, workspaces } = await requireContext();
  const counts = await sql<{ workspace_id: number; leads: number; deals: number; icps: number }>(
    `SELECT w.id AS workspace_id,
       (SELECT COUNT(*)::int FROM leads l WHERE l.workspace_id = w.id) AS leads,
       (SELECT COUNT(*)::int FROM deals d WHERE d.workspace_id = w.id) AS deals,
       (SELECT COUNT(*)::int FROM icps i WHERE i.workspace_id = w.id) AS icps
     FROM workspaces w WHERE w.id = ANY($1::int[])`,
    [workspaces.map((w) => w.id)]
  );
  const byId = new Map(counts.map((c) => [c.workspace_id, c]));

  return (
    <div className="settings">
      <div className="page-head">
        <div>
          <div className="crumb">Each company has its own leads, deals, contacts, scripts and ICPs.</div>
          <h1>Companies</h1>
        </div>
        <div className="actions">
          <WorkspaceButton label="New company" />
        </div>
      </div>
      <section className="panel">
        <ul className="row-list">
          {workspaces.map((w) => {
            const c = byId.get(w.id);
            return (
              <li key={w.id}>
                <div className="grow">
                  <strong>{w.name}</strong> {w.id === workspace.id && <span className="badge won">Current</span>}
                  <div className="muted">
                    {c?.leads ?? 0} leads · {c?.deals ?? 0} deals · {c?.icps ?? 0} ICPs
                    {w.website ? ` · ${w.website}` : ""}
                  </div>
                  {w.description && <div className="muted">{w.description}</div>}
                </div>
                <div className="actions">
                  <WorkspaceButton workspace={w} label="Edit" className="btn small quiet" />
                  {workspaces.length > 1 && <DeleteWorkspaceButton workspace={w} />}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
