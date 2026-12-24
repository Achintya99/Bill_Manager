/** Grey shimmering placeholders shown while data loads. */
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="card list-card" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="list-row">
          <span className="skeleton" style={{ width: 40, height: 40, borderRadius: 12 }} />
          <div className="list-row-main" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="skeleton" style={{ width: `${55 + ((i * 17) % 30)}%`, height: 12 }} />
            <span className="skeleton" style={{ width: "35%", height: 10 }} />
          </div>
          <span className="skeleton" style={{ width: 56, height: 14 }} />
        </div>
      ))}
    </div>
  );
}
