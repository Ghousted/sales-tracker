"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { switchWorkspace } from "@/app/actions";

/** Changes the current company. Every page shows only that company's data. */
export default function WorkspaceSwitcher({
  current,
  workspaces,
}: {
  current: number;
  workspaces: { id: number; name: string }[];
}) {
  const pathname = usePathname();
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={switchWorkspace} className="ws-switch">
      <input type="hidden" name="back" value={pathname} />
      <label className="ws-label" htmlFor="ws-select">
        Company
      </label>
      <div className="ws-row">
        <select
          id="ws-select"
          name="workspace_id"
          defaultValue={current}
          onChange={() => form.current?.requestSubmit()}
          aria-label="Current company"
        >
          {workspaces.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <Link href="/workspaces" className="btn quiet small" title="Manage companies">
          Manage
        </Link>
      </div>
      <noscript>
        <button type="submit" className="btn small">
          Switch
        </button>
      </noscript>
    </form>
  );
}
