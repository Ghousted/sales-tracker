import { wsId } from "@/lib/auth";
import { addNote, deleteNote } from "@/app/actions";
import { listNotes, type Note } from "@/lib/data";
import { formatDateTime } from "@/lib/format";
import SubmitButton from "@/components/SubmitButton";
import NoteTextarea from "@/components/NoteTextarea";

export default async function Notes({
  type,
  id,
}: {
  type: Note["entity_type"];
  id: number;
}) {
  const notes = await listNotes(await wsId(), type, id);
  return (
    <section className="panel" aria-labelledby={`notes-${type}-${id}`}>
      <h2 id={`notes-${type}-${id}`}>
        Notes {notes.length > 0 && <span className="muted tabular">{notes.length}</span>}
      </h2>
      <form action={addNote} className="note-form">
        <input type="hidden" name="entity_type" value={type} />
        <input type="hidden" name="entity_id" value={id} />
        <NoteTextarea />
        <div className="row">
          <span className="hint">
            <span className="kbd">⌘</span> <span className="kbd">Enter</span> to add
          </span>
          <SubmitButton className="btn primary small" pendingText="Adding...">
            Add note
          </SubmitButton>
        </div>
      </form>
      {notes.length > 0 && (
        <div className="notes">
          {notes.map((n) => (
            <article key={n.id} className="note">
              <div className="note-meta">
                <time dateTime={n.created_at}>{formatDateTime(n.created_at)}</time>
                <form action={deleteNote}>
                  <input type="hidden" name="id" value={n.id} />
                  <input type="hidden" name="entity_type" value={type} />
                  <input type="hidden" name="entity_id" value={id} />
                  <button type="submit" className="linkbtn" aria-label="Delete note">
                    Delete
                  </button>
                </form>
              </div>
              <div className="note-body">{n.body}</div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
