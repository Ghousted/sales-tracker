const TONES = ["#fde7d8", "#dceefe", "#e3f4e1", "#efe6fb", "#fdf1c9", "#fde2e4", "#e2f2f3"];
const INKS = ["#9a4a1c", "#1f5f8b", "#2f6b2a", "#5b3d93", "#7a5a00", "#a1323f", "#1f6468"];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function initials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return ((parts[0][0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** A round avatar with initials. The color comes from the name, so it stays the same. */
export default function Avatar({ name, size = 22 }: { name: string | null | undefined; size?: number }) {
  const i = hash(name ?? "") % TONES.length;
  return (
    <span
      className="avatar"
      aria-hidden="true"
      style={{ width: size, height: size, background: TONES[i], color: INKS[i], fontSize: Math.round(size * 0.42) }}
    >
      {initials(name)}
    </span>
  );
}

/** A name in a pill, with its avatar. */
export function PersonChip({ name, sub }: { name: string; sub?: string | null }) {
  return (
    <span className="person-chip">
      <Avatar name={name} size={20} />
      <span>{name}</span>
      {sub && <span className="muted">{sub}</span>}
    </span>
  );
}

/** A square tile with initials, for the header of a record page. */
export function Tile({ name }: { name: string }) {
  return (
    <span className="tile" aria-hidden="true">
      {initials(name)}
    </span>
  );
}
