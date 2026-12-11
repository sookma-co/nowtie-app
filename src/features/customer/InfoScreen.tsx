export function InfoScreen({ title, body, tone = "neutral" }: { title: string; body: string; tone?: "neutral" | "done" }) {
  return (
    <main className="screen" style={{ justifyContent: "center", textAlign: "center", alignItems: "center" }}>
      {tone === "done" ? (
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#0E7C6B" strokeWidth="2" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="m8 12 3 3 5-6" />
        </svg>
      ) : (
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#5B635F" strokeWidth="2" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 8v5M12 16h.01" />
        </svg>
      )}
      <h1 className="display" style={{ margin: 0, fontSize: 28 }}>
        {title}
      </h1>
      <p style={{ margin: 0, color: "#3A403D", maxWidth: 340 }}>{body}</p>
    </main>
  );
}
