"use client";

export default function NoteTextarea() {
  return (
    <textarea
      name="body"
      aria-label="New note"
      placeholder="Call notes, objections, what they said..."
      required
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          e.currentTarget.form?.requestSubmit();
        }
      }}
    />
  );
}
