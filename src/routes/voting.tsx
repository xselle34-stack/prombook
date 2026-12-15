import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { Crown, Check, ShieldCheck, UserRound, Award } from "lucide-react";
import { toast } from "sonner";
import { pageHead, eventId, winningCandidateIds } from "@/lib/prombook";
import { usePromBook } from "@/components/prombook-context";
import {
  useCandidates,
  useMyNominations,
  useMyVotes,
  usePromEvent,
  useVoteTally,
  type Candidate,
} from "@/lib/prombook-data";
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
  const { user, profile, requireUser } = usePromBook();
  const { data: candidates, isLoading, isError: candidatesError } = useCandidates();
  const { data: myVotes } = useMyVotes();
  const { data: myNominations, isError: nominationsError } = useMyNominations();
  const { data: event, isError: eventError } = usePromEvent();
  const qc = useQueryClient();
  const [category, setCategory] = useState<"queen" | "king">("queen");
  const [nominationCategory, setNominationCategory] = useState<"queen" | "king">("queen");
  const [nomineeName, setNomineeName] = useState("");
  const [nominationReason, setNominationReason] = useState("");
  const [submittingNomination, setSubmittingNomination] = useState(false);
  const [confirmCandidate, setConfirmCandidate] = useState<{ id: string; name: string; category: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const filtered = candidates?.filter((c) => c.category === category) ?? [];
  const existingVote = myVotes?.find((v) => v.category === category);
  const started = Boolean(event?.voting_starts_at);
  const votingOpen =
    started &&
    Boolean(event && new Date(event.voting_starts_at!).getTime() <= now) &&
    Boolean(event && new Date(event.voting_closes_at).getTime() > now);
  const votingClosed =
    started && Boolean(event && new Date(event.voting_closes_at).getTime() <= now);
  const { data: tally } = useVoteTally(votingClosed);

  async function submitNomination(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      requireUser();
      return;
    }
    if (!profile?.school_id || !event) {
      toast.error("Your school or prom event could not be loaded.");
      return;
    }
    const cleanedName = nomineeName.trim();
    if (!cleanedName) return;

    setSubmittingNomination(true);
    try {
      const { error } = await supabase.from("prom_nominations").insert({
        school_id: profile.school_id,
        event_id: eventId,
        submitted_by: user.id,
        nominee_name: cleanedName,
        category: nominationCategory,
        reason: nominationReason.trim(),
      });
      if (error) throw error;
      toast.success("Your nomination was sent to the school admin.");
      setNomineeName("");
      setNominationReason("");
      await qc.invalidateQueries({ queryKey: ["my-nominations", user.id] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not submit nomination.");
    } finally {
      setSubmittingNomination(false);
    }
  }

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

      <div
        style={{
          padding: "12px 16px",
          background: votingOpen ? "var(--accent)" : "var(--secondary)",
          fontSize: 13,
        }}
      >
        {eventError
          ? "Unable to load the prom event."
          : !event
          ? "Prom event details are unavailable."
          : !started
            ? "Voting has not opened. You can nominate students until the admin starts voting."
            : votingClosed
              ? "Voting is closed. Final results are now visible."
              : `Voting is open until ${new Date(event.voting_closes_at).toLocaleString()}.`}
      </div>

      {event && !started && (
        <section style={{ padding: 16, borderBottom: "1px solid var(--border)" }}>
          <h3 style={{ margin: "0 0 10px", fontSize: 16 }}>Nominate a student</h3>
          <form onSubmit={(e) => void submitNomination(e)}>
            <label className="field">
              Student's full name
              <input
                required
                maxLength={80}
                value={nomineeName}
                onChange={(e) => setNomineeName(e.target.value)}
                placeholder="Nominee's full name"
              />
            </label>
            <label className="field">
              Category
              <select
                value={nominationCategory}
                onChange={(e) => setNominationCategory(e.target.value as "queen" | "king")}
              >
                <option value="queen">Prom Queen</option>
                <option value="king">Prom King</option>
              </select>
            </label>
            <label className="field">
              Why are you nominating them? (optional)
              <textarea
                maxLength={300}
                value={nominationReason}
                onChange={(e) => setNominationReason(e.target.value)}
                rows={2}
              />
            </label>
            <button
              type="submit"
              disabled={submittingNomination}
              style={{
                width: "100%",
                padding: 11,
                border: 0,
                borderRadius: 9,
                background: "var(--primary)",
                color: "var(--primary-foreground)",
                fontWeight: 700,
              }}
            >
              {submittingNomination ? "Sending…" : "Submit nomination"}
            </button>
          </form>
          {!!myNominations?.length && (
            <div style={{ marginTop: 12, fontSize: 12, color: "var(--muted-foreground)" }}>
              {myNominations.map((nomination) => (
                <div key={nomination.id}>
                  {nomination.nominee_name} · Prom {nomination.category} · {nomination.status}
                </div>
              ))}
            </div>
          )}
          {nominationsError && (
            <p style={{ color: "var(--destructive)", fontSize: 12 }}>
              Could not load your nomination history.
            </p>
          )}
        </section>
      )}

      {isLoading && (
        <div style={{ padding: "40px 0", textAlign: "center", color: "var(--muted-foreground)", fontSize: 13 }}>
          Loading nominees…
        </div>
      )}
      {candidatesError && (
        <p style={{ padding: 16, color: "var(--destructive)", fontSize: 13 }}>
          Could not load nominees. Refresh and try again.
        </p>
      )}

      {!isLoading && !candidatesError && !filtered.length && (
        <div className="empty-state">
          <Crown size={36} />
          <h3>No approved nominees yet.</h3>
          <p>Approved candidates will appear here before voting opens.</p>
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

      {votingClosed && (
        <VotingResults
          candidates={filtered}
          tally={tally ?? {}}
          category={category}
        />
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
                  disabled={!votingOpen || !!existingVote}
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
                      : existingVote || !votingOpen
                        ? "var(--secondary)"
                        : "var(--card)",
                    color: voted
                      ? "var(--primary-foreground)"
                      : existingVote || !votingOpen
                        ? "var(--muted-foreground)"
                        : "var(--foreground)",
                    fontWeight: 600,
                    fontSize: 13,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    cursor: existingVote || !votingOpen ? "default" : "pointer",
                  }}
                >
                  {voted ? (
                    <><Check size={14} /> Your vote</>
                  ) : existingVote ? (
                    "Vote cast"
                  ) : votingClosed ? (
                    "Voting closed"
                  ) : !votingOpen ? (
                    "Not open"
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

function VotingResults({
  candidates,
  tally,
  category,
}: {
  candidates: Candidate[];
  tally: Record<string, number>;
  category: "queen" | "king";
}) {
  if (!candidates.length) return null;
  const totalVotes = candidates.reduce(
    (sum, candidate) => sum + (tally[candidate.id] ?? 0),
    0,
  );
  const winners = new Set(winningCandidateIds(candidates, tally));

  return (
    <section
      style={{
        padding: 16,
        margin: "16px",
        border: "1px solid var(--border)",
        borderRadius: 12,
        background: "var(--card)",
      }}
    >
      <h3
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          margin: "0 0 12px",
        }}
      >
        <Award size={19} /> Final Prom {category}
        {winners.length > 1 ? " co-winners" : " results"}
      </h3>
      {candidates
        .slice()
        .sort((a, b) => (tally[b.id] ?? 0) - (tally[a.id] ?? 0))
        .map((candidate) => {
          const votes = tally[candidate.id] ?? 0;
          const winner = winners.has(candidate.id);
          const percentage =
            totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
          return (
            <div key={candidate.id} style={{ marginBottom: 12 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 8,
                  marginBottom: 5,
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                <span>
                  {candidate.display_name}
                  {winner && (
                    <strong style={{ marginLeft: 8, color: "var(--primary)" }}>
                      {winners.size > 1 ? "Co-winner" : "Winner"}
                    </strong>
                  )}
                </span>
                <span>
                  {votes} vote{votes === 1 ? "" : "s"}
                </span>
              </div>
              <div className="vote-bar-bg">
                <div
                  className="vote-bar-fill"
                  style={{ width: `${percentage}%` }}
                />
              </div>
            </div>
          );
        })}
      {!totalVotes && (
        <p
          style={{ margin: 0, color: "var(--muted-foreground)", fontSize: 13 }}
        >
          No votes were cast in this category.
        </p>
      )}
    </section>
  );
}
