export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="skeleton" style={{ width: 220, height: 48, marginBottom: 28, borderRadius: 12 }} />
      <div className="skeleton" style={{ height: 44, maxWidth: 520, marginBottom: 16, borderRadius: 9999 }} />
      <div className="skeleton" style={{ height: 420, borderRadius: 20 }} />
    </div>
  );
}
