import { deleteScript } from "@/app/actions";
import ConfirmButton from "@/components/ConfirmButton";
import CopyButton from "@/components/CopyButton";
import { ScriptModalButton } from "@/components/Forms";
import { SCRIPT_CATEGORIES } from "@/lib/constants";
import { listScripts, type Script } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Scripts" };

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export default async function ScriptsPage() {
  const scripts = await listScripts();
  const groups = new Map<string, Script[]>();
  for (const c of SCRIPT_CATEGORIES) groups.set(c, []);
  for (const s of scripts) {
    if (!groups.has(s.category)) groups.set(s.category, []);
    groups.get(s.category)!.push(s);
  }
  const filled = [...groups.entries()].filter(([, list]) => list.length > 0);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Scripts</h1>
          <div className="muted">Starting points, not word-for-word reads. Fill in the [brackets] and say it your way.</div>
        </div>
        <ScriptModalButton label="New script" />
      </div>
      <nav className="chips" aria-label="Script categories">
        {filled.map(([cat]) => (
          <a key={cat} className="chip" href={`#${slug(cat)}`}>{cat}</a>
        ))}
      </nav>
      {filled.length === 0 && <div className="panel empty">No scripts yet.</div>}
      {filled.map(([cat, list]) => (
        <section key={cat} id={slug(cat)} className="script-group">
          <h2>{cat}</h2>
          {list.map((s) => (
            <article key={s.id} className="panel script-card">
              <div className="script-head">
                <h3>{s.title}</h3>
                <div className="script-tools">
                  <CopyButton text={s.body} />
                  <ScriptModalButton script={s} label="Edit" className="btn small" />
                  <form action={deleteScript}>
                    <input type="hidden" name="id" value={s.id} />
                    <ConfirmButton message="Delete this script?" detail={`"${s.title}" will be removed. You cannot undo this.`} className="btn small danger">Delete</ConfirmButton>
                  </form>
                </div>
              </div>
              <pre className="script-body">{s.body}</pre>
            </article>
          ))}
        </section>
      ))}
    </>
  );
}
