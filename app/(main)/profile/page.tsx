import { headers } from "next/headers";
import CopyButton from "@/components/CopyButton";
import { ApiKeyMaker, PasswordForm, ProfileForm, RevokeKeyButton } from "@/components/Settings";
import { requireContext } from "@/lib/auth";
import { listActivity, listApiKeys } from "@/lib/apiKeys";
import { formatDate, timeAgo } from "@/lib/format";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile" };

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ setup?: string }> }) {
  const { setup } = await searchParams;
  const { user, workspace, workspaces } = await requireContext();
  const [keys, activity] = await Promise.all([listApiKeys(user.id), listActivity(workspace.id)]);
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "your-app.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const mcpUrl = `${proto}://${host}/api/mcp`;
  const claudeCode = `claude mcp add --transport http sales-tracker ${mcpUrl} \\\n  --header "Authorization: Bearer YOUR_API_KEY"`;
  const jsonConfig = JSON.stringify(
    { mcpServers: { "sales-tracker": { type: "http", url: mcpUrl, headers: { Authorization: "Bearer YOUR_API_KEY" } } } },
    null,
    2
  );

  return (
    <div className="settings">
      <div className="page-head">
        <div>
          <div className="crumb">{user.email}</div>
          <h1>Profile</h1>
        </div>
      </div>

      {(setup || !user.has_password) && (
        <div className="notice" role="status">
          Set your own password now. After that, the shared password no longer works for {user.email}.
        </div>
      )}

      <section className="panel" aria-labelledby="pw-title">
        <h2 id="pw-title">{user.has_password ? "Password" : "Set your password"}</h2>
        <PasswordForm hasPassword={user.has_password} />
      </section>

      <section className="panel" aria-labelledby="me-title">
        <h2 id="me-title">Account</h2>
        <ProfileForm name={user.name} email={user.email} />
      </section>

      <section className="panel" aria-labelledby="keys-title">
        <h2 id="keys-title">Agent access</h2>
        <p className="muted">
          An API key lets an AI agent work in one company. Read-only keys can look at leads, deals and ICPs but cannot
          change anything.
        </p>
        <ApiKeyMaker workspaces={workspaces.map((w) => ({ id: w.id, name: w.name }))} current={workspace.id} />
        {keys.length > 0 && (
          <ul className="row-list" style={{ marginTop: 16 }}>
            {keys.map((k) => (
              <li key={k.id}>
                <div className="grow">
                  <strong>{k.name}</strong>{" "}
                  <span className={`badge${k.scope === "read" ? "" : " blue"}`}>{k.scope === "read" ? "Read only" : "Read and write"}</span>
                  <div className="muted">
                    {k.workspace_name} · <code>{k.key_prefix}…</code> · made {formatDate(k.created_at)} ·{" "}
                    {k.last_used_at ? `last used ${formatDate(k.last_used_at)}` : "never used"}
                  </div>
                </div>
                <RevokeKeyButton id={k.id} name={k.name} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" aria-labelledby="activity-title">
        <h2 id="activity-title">Agent activity in {workspace.name}</h2>
        {activity.length === 0 ? (
          <p className="muted">No agent changes yet.</p>
        ) : (
          <ul className="row-list">
            {activity.map((a) => (
              <li key={a.id}>
                <div className="grow">
                  {a.entity_type && a.entity_id ? <Link href={`/${a.entity_type}s/${a.entity_id}`}>{a.summary}</Link> : a.summary}
                  <div className="muted">
                    {a.agent_name} · {timeAgo(a.created_at)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" aria-labelledby="mcp-title">
        <h2 id="mcp-title">Connect an AI agent (MCP)</h2>
        <p className="muted">
          The MCP server is at <code>{mcpUrl}</code>. Send your API key in the Authorization header.
        </p>
        <h3>Claude Code</h3>
        <pre className="code-block">{claudeCode}</pre>
        <div className="form-actions" style={{ justifyContent: "flex-start" }}>
          <CopyButton text={claudeCode.replace("\\\n  ", "")} className="btn small" />
        </div>
        <h3>Other MCP clients (JSON config)</h3>
        <pre className="code-block">{jsonConfig}</pre>
        <div className="form-actions" style={{ justifyContent: "flex-start" }}>
          <CopyButton text={jsonConfig} className="btn small" />
        </div>
        <p className="muted">
          Then ask the agent, for example: &ldquo;Use the find_leads prompt for my dental ICP and add 20 new leads with
          contacts.&rdquo;
        </p>
      </section>
    </div>
  );
}
