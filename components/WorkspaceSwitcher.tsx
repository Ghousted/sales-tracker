"use client";

import { usePathname } from "next/navigation";
import { useRef } from "react";
import { switchWorkspace } from "@/app/actions";
import Avatar from "@/components/Avatar";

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
  const name = workspaces.find((w) => w.id === current)?.name ?? "";
  return (
    <form ref={form} action={switchWorkspace} className="ws-switch">
      <input type="hidden" name="back" value={pathname} />
      <Avatar name={name} size={24} />
      <select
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
      <noscript>
        <button type="submit" className="btn small">
          Switch
        </button>
      </noscript>
    </form>
  );
}
