import { addNote, deleteNote } from "@/app/actions";
import { listNotes, type Note } from "@/lib/data";
import { formatDateTime } from "@/lib/format";
import SubmitButton from "@/components/SubmitButton";

export default async function Notes({
  type,
  id,
}: {
  type: Note["entity_type"];
  id: number;
}) {
  const notes = await listNotes(type, id);
  return (
    <section className="panel">
      <h2>Notes</h2>
      <form action={addNote}>
        <input type="hidden" name="entity_type" value={type} />
        <input type="hidden" name="entity_id" value={id} />
        <textarea
          name="body"
          placeholder="Call notes, what they said, objections, next steps..."
          required
        />
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
          <SubmitButton className="btn primary small" pendingText="Adding...">
            Add note
          </SubmitButton>
        </div>
      </form>
      <div className="notes">
        {notes.length === 0 && <div className="empty">No notes yet.</div>}
        {notes.map((n) => (
          <div key={n.id} className="note">
            <div className="note-meta">
              <span>{formatDateTime(n.created_at)}</span>
              <form action={deleteNote}>
                <input type="hidden" name="id" value={n.id} />
                <input type="hidden" name="entity_type" value={type} />
                <input type="hidden" name="entity_id" value={id} />
                <button type="submit" className="linkbtn">
                  Delete
                </button>
              </form>
            </div>
            <div className="note-body">{n.body}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
