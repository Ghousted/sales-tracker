"use client";

import { useState } from "react";
import {
  changePassword,
  deleteIcp,
  deleteWorkspace,
  makeApiKey,
  removeApiKey,
  saveIcp,
  saveProfile,
  saveWorkspace,
  type ActionResult,
} from "@/app/actions";
import { ActionForm, Dialog } from "@/components/ActionDialog";
import ConfirmButton from "@/components/ConfirmButton";
import CopyButton from "@/components/CopyButton";
import SubmitButton from "@/components/SubmitButton";
import type { Icp } from "@/lib/data";

/** A form that stays on the page and shows the result of its action. */
function InlineForm({
  action,
  submitLabel,
  doneMessage,
  children,
  resetOnDone,
}: {
  action: (fd: FormData) => Promise<ActionResult>;
  submitLabel: string;
  doneMessage: string;
  children: React.ReactNode;
  resetOnDone?: boolean;
}) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      action={async (fd) => {
        setMsg(null);
        const res = await action(fd);
        setMsg(res.ok ? { ok: true, text: doneMessage } : { ok: false, text: res.error });
      }}
      onSubmit={(e) => {
        if (resetOnDone) {
          const f = e.currentTarget;
          setTimeout(() => f.reset(), 0);
        }
      }}
    >
      {msg && (
        <div className={msg.ok ? "notice" : "alert"} role={msg.ok ? "status" : "alert"}>
          {msg.text}
        </div>
      )}
      {children}
      <div className="form-actions">
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}

/* ---------- profile ---------- */

export function ProfileForm({ name, email }: { name: string | null; email: string }) {
  return (
    <InlineForm action={saveProfile} submitLabel="Save profile" doneMessage="Profile saved.">
      <div className="form-grid">
        <label className="field">
          Name
          <input name="name" defaultValue={name ?? ""} autoComplete="name" />
        </label>
        <label className="field">
          Email
          <input value={email} readOnly disabled />
        </label>
      </div>
    </InlineForm>
  );
}

export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  return (
    <InlineForm
      action={async (fd) => {
        const res = await changePassword(fd);
        if (res.ok) setTimeout(() => window.location.assign("/profile"), 900);
        return res;
      }}
      submitLabel={hasPassword ? "Change password" : "Set password"}
      doneMessage="Password saved. Other browsers are now signed out."
      resetOnDone
    >
      <div className="form-grid">
        {hasPassword && (
          <label className="field full">
            Current password
            <input type="password" name="current" autoComplete="current-password" required />
          </label>
        )}
        <label className="field">
          New password
          <input type="password" name="password" autoComplete="new-password" minLength={10} required />
        </label>
        <label className="field">
          Repeat new password
          <input type="password" name="confirm" autoComplete="new-password" minLength={10} required />
        </label>
      </div>
    </InlineForm>
  );
}

/* ---------- API keys ---------- */

export function ApiKeyMaker({
  workspaces,
  current,
}: {
  workspaces: { id: number; name: string }[];
  current: number;
}) {
  const [key, setKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="stack">
      {key && (
        <div className="key-reveal" role="status">
          <code>{key}</code>
          <CopyButton text={key} className="btn small" />
          <span>Copy it now. You will not see this key again.</span>
        </div>
      )}
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      <form
        action={async (fd) => {
          setError(null);
          const res = await makeApiKey(fd);
          if (res.ok) setKey(res.key);
          else setError(res.error);
        }}
      >
        <div className="form-grid">
          <label className="field">
            Key name
            <input name="name" placeholder="Claude lead finder" required autoComplete="off" />
          </label>
          <label className="field">
            Company
            <select name="workspace_id" defaultValue={current}>
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Access
            <select name="scope" defaultValue="write">
              <option value="write">Read and write</option>
              <option value="read">Read only</option>
            </select>
          </label>
        </div>
        <div className="form-actions">
          <SubmitButton pendingText="Making key...">Make API key</SubmitButton>
        </div>
      </form>
    </div>
  );
}

export function RevokeKeyButton({ id, name }: { id: number; name: string }) {
  return (
    <form
      action={async (fd) => {
        const res = await removeApiKey(fd);
        if (res.ok) window.location.reload();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <ConfirmButton
        title="Revoke this key?"
        message={`Agents that use "${name}" stop working at once.`}
        confirmLabel="Revoke"
        className="btn small danger"
      >
        Revoke
      </ConfirmButton>
    </form>
  );
}

/* ---------- workspaces ---------- */

type WorkspaceLite = { id: number; name: string; description: string | null; website: string | null };

export function WorkspaceButton({
  workspace,
  label,
  className = "btn primary",
}: {
  workspace?: WorkspaceLite;
  label: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} data-new={workspace ? undefined : ""}>
        {label}
      </button>
      <Dialog open={open} onClose={close} title={workspace ? "Edit company" : "New company"}>
        <div className="page-head">
          <h1>{workspace ? workspace.name : "New company"}</h1>
        </div>
        <ActionForm action={saveWorkspace} onDone={close} onCancel={close} submitLabel={workspace ? "Save company" : "Add company"}>
          {workspace && <input type="hidden" name="id" value={workspace.id} />}
          <div className="form-grid">
            <label className="field">
              Company name
              <input name="name" defaultValue={workspace?.name ?? ""} required autoFocus autoComplete="off" />
            </label>
            <label className="field">
              Website
              <input name="website" defaultValue={workspace?.website ?? ""} placeholder="example.com" autoComplete="off" />
            </label>
            <label className="field full">
              What you sell
              <textarea
                name="description"
                rows={4}
                defaultValue={workspace?.description ?? ""}
                placeholder="The offer, the price range and the problem it solves. Agents read this to judge fit."
              />
            </label>
          </div>
        </ActionForm>
      </Dialog>
    </>
  );
}

export function DeleteWorkspaceButton({ workspace }: { workspace: WorkspaceLite }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      action={async (fd) => {
        setError(null);
        const res = await deleteWorkspace(fd);
        if (res.ok) window.location.assign("/workspaces");
        else setError(res.error);
      }}
    >
      <input type="hidden" name="id" value={workspace.id} />
      <ConfirmButton
        title={`Delete ${workspace.name}?`}
        message="All its leads, deals, contacts, notes, scripts, ICPs and API keys are deleted. You cannot undo this."
        className="btn small danger"
      >
        {error ?? "Delete"}
      </ConfirmButton>
    </form>
  );
}

/* ---------- ICPs ---------- */

export function IcpButton({ icp, label, className = "btn primary" }: { icp?: Icp; label: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} data-new={icp ? undefined : ""}>
        {label}
      </button>
      <Dialog open={open} onClose={close} title={icp ? "Edit ICP" : "New ICP"}>
        <div className="page-head">
          <h1>{icp ? icp.name : "New ICP"}</h1>
        </div>
        <ActionForm action={saveIcp} onDone={close} onCancel={close} submitLabel={icp ? "Save ICP" : "Add ICP"}>
          {icp && <input type="hidden" name="id" value={icp.id} />}
          <div className="form-grid">
            <label className="field">
              Name
              <input name="name" defaultValue={icp?.name ?? ""} placeholder="Multi-branch dental clinics" required autoFocus autoComplete="off" />
            </label>
            <label className="check">
              <input type="checkbox" name="active" defaultChecked={icp ? icp.active : true} />
              Agents can use this ICP
            </label>
            <label className="field full">
              Who they are
              <textarea
                name="summary"
                rows={3}
                defaultValue={icp?.summary ?? ""}
                placeholder="Owner-run clinic chains that track stock in spreadsheets and lose money to expired supplies."
              />
            </label>
            <label className="field">
              Industries
              <input name="industries" defaultValue={icp?.industries ?? ""} placeholder="Dental, optical, pharmacy" autoComplete="off" />
            </label>
            <label className="field">
              Locations
              <input name="locations" defaultValue={icp?.locations ?? ""} placeholder="Metro Manila, Cebu" autoComplete="off" />
            </label>
            <label className="field">
              Company size
              <input name="company_size" defaultValue={icp?.company_size ?? ""} placeholder="20 to 200 staff" autoComplete="off" />
            </label>
            <label className="field">
              Minimum branches
              <input name="min_branches" type="number" min={0} inputMode="numeric" defaultValue={icp?.min_branches ?? ""} />
            </label>
            <label className="field full">
              People to reach
              <input name="roles" defaultValue={icp?.roles ?? ""} placeholder="Owner, operations head, purchasing manager" autoComplete="off" />
            </label>
            <label className="field full">
              Buying signals
              <textarea name="signals" rows={2} defaultValue={icp?.signals ?? ""} placeholder="New branch opened, hiring inventory staff" />
            </label>
            <label className="field full">
              Not a fit when
              <textarea name="exclusions" rows={2} defaultValue={icp?.exclusions ?? ""} placeholder="Single location, government owned, already uses an ERP" />
            </label>
            <label className="field full">
              Search terms
              <textarea
                name="search_terms"
                rows={2}
                defaultValue={icp?.search_terms ?? ""}
                placeholder="One per line, for example: dental clinic Quezon City"
              />
            </label>
          </div>
        </ActionForm>
      </Dialog>
    </>
  );
}

export function DeleteIcpButton({ icp }: { icp: Icp }) {
  return (
    <form
      action={async (fd) => {
        const res = await deleteIcp(fd);
        if (res.ok) window.location.reload();
      }}
    >
      <input type="hidden" name="id" value={icp.id} />
      <ConfirmButton
        title="Delete this ICP?"
        message={`"${icp.name}" will be removed. Its leads stay, without an ICP.`}
        className="btn small quiet quiet-danger"
      >
        Delete
      </ConfirmButton>
    </form>
  );
}
