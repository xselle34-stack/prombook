import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { Crown, Check, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";
import { pageHead, eventId } from "@/lib/prombook";
import { usePromBook } from "@/components/prombook-context";
import { useCandidates, useMyVotes } from "@/lib/prombook-data";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";

export const Route = createFileRoute("/voting")({
  component: Voting,
  head: () =>
    pageHead("Prom Royalty", "Vote for your prom king and queen."),
});

// ── Confetti ─────────────────────────────────────────────────────────────────

function Confetti() {
  const pieces = Array.from({ length: 24 }).map((_, i) => ({
    id: i,
    left: `${Math.random() * 100}%`,
    delay: `${Math.random() * 0.8}s`,
    duration: `${1.4 + Math.random() * 1.2}s`,
    color: ["#FF6B6B", "#FFD93D", "#6BCB77", "#4D96FF", "#C77DFF"][i % 5],
    rotate: Math.random() > 0.5 ? "2px" : "8px",
  }));

  return (
    <div style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 999 }}>
      {pieces.map((p) => (
        <div
          key={p.id}
          className="confetti-piece"
          style={{
            left: p.left,
            top: "-10px",
            background: p.color,
            animationDuration: p.duration,
            animationDelay: p.delay,
            borderRadius: p.rotate,
          }}
        />
      ))}
    </div>
  );
}

// ── Voting page ───────────────────────────────────────────────────────────────

function Voting() {
  const { user, requireUser } = usePromBook();
  const { data: candidates, isLoading } = useCandidates();
  const { data: myVotes } = useMyVotes();
  const qc = useQueryClient();
  const [category, setCategory] = useState<"queen" | "king">("queen");
  const [confirmCandidate, setConfirmCandidate] = useState<{ id: string; name: string; category: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);

  const filtered = candidates?.filter((c) => c.category === category) ?? [];
  const existingVote = myVotes?.find((v) => v.category === category);

  async function castVote() {
    if (!confirmCandidate || !user) return;
    setBusy(true);
    const { error } = await supabase.from("votes").insert({
      user_id: user.id,
      event_id: eventId,
      candidate_id: confirmCandidate.id,
      category: confirmCandidate.category,
    });
    if (error) {
      toast.error(error.code === "23505" ? "You already voted in this category." : error.message);
    } else {
      setShowConfetti(true);
      setTimeout(() => setShowConfetti(false), 2500);
      toast.success("Your vote is in! 👑");
      await qc.invalidateQueries({ queryKey: ["my-votes"] });
      setConfirmCandidate(null);
    }
    setBusy(false);
  }

  return (
    <div className="page">
      {showConfetti && <Confetti />}

      {/* Header */}
      <div
        style={{
          background: "var(--snap)",
          padding: "20px 16px",
          display: "flex",
          alignItems: "center",
          gap: 14,
        }}
      >
        <Crown size={36} style={{ color: "#111", flexShrink: 0 }} />
        <div>
          <div style={{ fontWeight: 800, fontSize: 18, fontFamily: "var(--font-display)" }}>
            Prom Royalty
          </div>
          <div style={{ fontSize: 13, color: "var(--blush-foreground)", marginTop: 2 }}>
            One vote per category. Final and private.
          </div>
        </div>
      </div>

      {/* Category tabs */}
      <div className="tab-bar">
        {(["queen", "king"] as const).map((c) => (
          <button
            key={c}
            className={`tab-btn ${category === c ? "active" : ""}`}
            onClick={() => setCategory(c)}
          >
            Prom {c === "queen" ? "Queen" : "King"}
          </button>
        ))}
      </div>

      {isLoading && (
        <div style={{ padding: "40px 0", textAlign: "center", color: "var(--muted-foreground)", fontSize: 13 }}>
          Loading nominees…
        </div>
      )}

      {!isLoading && !filtered.length && (
        <div className="empty-state">
          <Crown size={36} />
          <h3>Voting hasn't opened yet.</h3>
          <p>The admin will select nominees soon. Check back closer to prom night.</p>
        </div>
      )}

      {existingVote && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 16px",
            background: "var(--accent)",
            color: "var(--primary)",
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          <Check size={16} />
          Your {category} vote is saved.
        </div>
      )}

      <div className="candidate-grid">
        {filtered.map((c) => {
          const voted = existingVote?.candidate_id === c.id;
          return (
            <div key={c.id} className="candidate-card">
              <div className="candidate-photo">
                {c.avatar_url ? (
                  <img src={c.avatar_url} alt={c.display_name} />
                ) : (
                  <UserRound size={48} color="var(--muted-foreground)" />
                )}
              </div>
              <div className="candidate-info">
                <div style={{ fontWeight: 700, fontSize: 15 }}>{c.display_name}</div>
                <div style={{ fontSize: 12, color: "var(--muted-foreground)", marginTop: 2 }}>
                  Nominee
                </div>
                <button
                  disabled={!!existingVote}
                  onClick={() => {
                    if (requireUser())
                      setConfirmCandidate({ id: c.id, name: c.display_name, category: c.category });
                  }}
                  style={{
                    marginTop: 10,
                    width: "100%",
                    padding: "9px 0",
                    borderRadius: 8,
                    border: voted ? "none" : "1px solid var(--border)",
                    background: voted
                      ? "var(--primary)"
                      : existingVote
                        ? "var(--secondary)"
                        : "var(--card)",
                    color: voted
                      ? "var(--primary-foreground)"
                      : existingVote
                        ? "var(--muted-foreground)"
                        : "var(--foreground)",
                    fontWeight: 600,
                    fontSize: 13,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    cursor: existingVote ? "default" : "pointer",
                  }}
                >
                  {voted ? (
                    <><Check size={14} /> Your vote</>
                  ) : existingVote ? (
                    "Vote cast"
                  ) : (
                    <><Crown size={14} /> Vote</>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <p
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          fontSize: 11,
          color: "var(--muted-foreground)",
          padding: "12px 16px 24px",
        }}
      >
        <ShieldCheck size={14} />
        Your ballot is private and cannot be changed after confirming.
      </p>

      {/* Confirm dialog */}
      {confirmCandidate && (
        <div className="sheet-overlay" onClick={() => setConfirmCandidate(null)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <div className="sheet-body" style={{ textAlign: "center" }}>
              <Crown size={40} style={{ margin: "0 auto 12px", color: "var(--blush-foreground)" }} />
              <div style={{ fontSize: 20, fontWeight: 800, fontFamily: "var(--font-display)" }}>
                Give {confirmCandidate.name.split(" ")[0]} the crown?
              </div>
              <p style={{ color: "var(--muted-foreground)", fontSize: 13, margin: "10px 0 24px", lineHeight: 1.6 }}>
                This is your final vote for prom {confirmCandidate.category}. You cannot change it.
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <button
                  disabled={busy}
                  onClick={() => void castVote()}
                  style={{
                    padding: "13px",
                    borderRadius: 12,
                    border: "none",
                    background: "var(--primary)",
                    color: "var(--primary-foreground)",
                    fontWeight: 700,
                    fontSize: 15,
                    cursor: "pointer",
                  }}
                >
                  {busy ? "Saving…" : "Confirm my vote 👑"}
                </button>
                <button
                  onClick={() => setConfirmCandidate(null)}
                  style={{
                    padding: "13px",
                    borderRadius: 12,
                    border: "1px solid var(--border)",
                    background: "transparent",
                    fontWeight: 600,
                    fontSize: 15,
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
