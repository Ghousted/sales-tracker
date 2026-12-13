import { wsId } from "@/lib/auth";
import { DeleteScriptButton, ScriptButton } from "@/components/ActionDialog";
import CopyButton from "@/components/CopyButton";
import { SCRIPT_CATEGORIES } from "@/lib/constants";
import { listScripts, type Script } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Scripts" };

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export default async function ScriptsPage() {
  const scripts = await listScripts(await wsId());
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
          <div className="crumb">Starting points, not word-for-word reads. Fill in the [brackets] and say it your way.</div>
          <h1>Scripts</h1>
        </div>
        <div className="actions">
          <ScriptButton label="New script" />
        </div>
      </div>
      <nav className="chips" aria-label="Script categories">
        {filled.map(([cat]) => (
          <a key={cat} className="chip" href={`#${slug(cat)}`}>
            {cat}
          </a>
        ))}
      </nav>
      {filled.length === 0 && (
        <div className="panel empty">
          <span className="serif">No scripts yet</span>
        </div>
      )}
      {filled.map(([cat, list]) => (
        <section key={cat} id={slug(cat)} className="script-group">
          <h2>{cat}</h2>
          {list.map((s) => (
            <article key={s.id} className="panel script-card">
              <div className="script-head">
                <h3>{s.title}</h3>
                <div className="script-tools">
                  <CopyButton text={s.body} className="btn small quiet" />
                  <ScriptButton script={s} label="Edit" className="btn small quiet" />
                  <DeleteScriptButton script={s} />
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
