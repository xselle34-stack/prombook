import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import {
  Crown,
  Plus,
  Trash2,
  BarChart2,
  Shield,
  UserRound,
  Clock3,
  Check,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  eventId,
  pageHead,
  validatePhoto,
  winningCandidateIds,
} from "@/lib/prombook";
import { usePromBook } from "@/components/prombook-context";
import {
  useCandidates,
  useNominations,
  usePromEvent,
  useVoteTally,
  type PromNomination,
} from "@/lib/prombook-data";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";

export const Route = createFileRoute("/admin")({
  component: AdminDashboard,
  head: () => pageHead("Admin Dashboard", "Manage prom royalty nominees and view vote results."),
});

function useCurrentTime() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function AdminDashboard() {
  const { user, profile, ready } = usePromBook();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"candidates" | "results">("candidates");

  // Gate: redirect if not admin
  useEffect(() => {
    if (!ready) return;
    if (!user || !profile?.is_admin) {
      void navigate({ to: "/" });
    }
  }, [ready, user, profile, navigate]);

  if (!ready || !profile?.is_admin) {
    return (
      <div className="page-pad">
        <div className="empty-state">
          <Shield size={40} />
          <h3>Access restricted</h3>
          <p>You need admin permissions to view this page.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      {/* Header */}
      <div
        style={{
          padding: "20px 16px 16px",
          borderBottom: "1px solid var(--border)",
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        <Crown size={28} style={{ color: "var(--blush-foreground)" }} />
        <div>
          <div style={{ fontWeight: 800, fontSize: 20, fontFamily: "var(--font-display)" }}>
            Admin Dashboard
          </div>
          <div style={{ fontSize: 12, color: "var(--muted-foreground)" }}>
            Manage nominees &amp; view results
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tab-bar">
        <button
          className={`tab-btn ${tab === "candidates" ? "active" : ""}`}
          onClick={() => setTab("candidates")}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 5, justifyContent: "center" }}>
            <Crown size={14} /> Nominees
          </span>
        </button>
        <button
          className={`tab-btn ${tab === "results" ? "active" : ""}`}
          onClick={() => setTab("results")}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 5, justifyContent: "center" }}>
            <BarChart2 size={14} /> Vote results
          </span>
        </button>
      </div>

      {tab === "candidates" ? <CandidatesPanel /> : <ResultsPanel />}
    </div>
  );
}

// ── Candidates panel ─────────────────────────────────────────────────────────

function VotingControls() {
  const { data: event, isError: eventError } = usePromEvent();
  const { data: candidates } = useCandidates();
  const qc = useQueryClient();
  const now = useCurrentTime();
  const [hours, setHours] = useState("24");
  const [busy, setBusy] = useState(false);
  const started = Boolean(event?.voting_starts_at);
  const closed =
    started && event
      ? new Date(event.voting_closes_at).getTime() <= now
      : false;

  async function startVoting() {
    const duration = Number(hours);
    if (!Number.isInteger(duration) || duration < 1 || duration > 720) {
      toast.error("Choose a duration between 1 and 720 hours.");
      return;
    }
    if (!event || !candidates?.length) {
      toast.error("Add at least one nominee before starting voting.");
      return;
    }

    setBusy(true);
    const startsAt = new Date();
    const closesAt = new Date(startsAt.getTime() + duration * 60 * 60 * 1000);
    try {
      const { data, error } = await supabase
        .from("prom_events")
        .update({
          voting_starts_at: startsAt.toISOString(),
          voting_closes_at: closesAt.toISOString(),
        })
        .eq("id", eventId)
        .is("voting_starts_at", null)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data)
        throw new Error(
          "Voting has already started or this event is unavailable.",
        );
      toast.success(
        `Voting is open for ${duration} hour${duration === 1 ? "" : "s"}.`,
      );
      await qc.invalidateQueries({ queryKey: ["prom-event", eventId] });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not start voting.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      style={{
        padding: 16,
        marginBottom: 20,
        border: "1px solid var(--border)",
        borderRadius: 12,
        background: "var(--card)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontWeight: 700,
        }}
      >
        <Clock3 size={17} /> Voting schedule
      </div>
      <p
        style={{
          margin: "8px 0 12px",
          color: "var(--muted-foreground)",
          fontSize: 13,
        }}
      >
        {eventError
          ? "Unable to load the prom event."
          : !event
            ? "The prom event could not be loaded."
            : !started
              ? "Voting is not open yet."
              : closed
                ? `Voting closed ${new Date(event.voting_closes_at).toLocaleString()}. Results are public.`
                : `Voting closes ${new Date(event.voting_closes_at).toLocaleString()}.`}
      </p>
      {!started && (
        <div
          style={{
            display: "flex",
            gap: 8,
            alignItems: "end",
            flexWrap: "wrap",
          }}
        >
          <label className="field" style={{ flex: "1 1 130px", margin: 0 }}>
            Duration (hours)
            <input
              type="number"
              min={1}
              max={720}
              step={1}
              value={hours}
              onChange={(e) => setHours(e.target.value)}
            />
          </label>
          <button
            type="button"
            disabled={busy || !event || !candidates?.length}
            onClick={() => void startVoting()}
            style={{
              padding: "11px 16px",
              border: 0,
              borderRadius: 9,
              background: "var(--primary)",
              color: "var(--primary-foreground)",
              fontWeight: 700,
              cursor:
                busy || !event || !candidates?.length
                  ? "not-allowed"
                  : "pointer",
            }}
          >
            {busy ? "Starting…" : "Start voting"}
          </button>
        </div>
      )}
    </section>
  );
}

function NominationQueue() {
  const { data: nominations, isLoading, isError } = useNominations();
  const pending =
    nominations?.filter((nomination) => nomination.status === "pending") ?? [];

  return (
    <section style={{ marginBottom: 24 }}>
      <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>Student nominations</h3>
      {isLoading && (
        <p style={{ color: "var(--muted-foreground)", fontSize: 13 }}>
          Loading nominations…
        </p>
      )}
      {isError && (
        <p style={{ color: "var(--destructive)", fontSize: 13 }}>
          Could not load nominations. Refresh and try again.
        </p>
      )}
      {!isLoading && !isError && !pending.length && (
        <p style={{ color: "var(--muted-foreground)", fontSize: 13 }}>
          No nominations are waiting for review.
        </p>
      )}
      {pending.map((nomination) => (
        <NominationReviewRow key={nomination.id} nomination={nomination} />
      ))}
    </section>
  );
}

function NominationReviewRow({ nomination }: { nomination: PromNomination }) {
  const { user } = usePromBook();
  const qc = useQueryClient();
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  async function review(status: "approved" | "rejected") {
    if (!user) return;
    setBusy(true);
    let avatarPath: string | null = null;
    try {
      if (status === "approved" && photo) {
        const ext =
          photo.type === "image/png"
            ? "png"
            : photo.type === "image/webp"
              ? "webp"
              : "jpg";
        avatarPath = `${user.id}/candidates/${crypto.randomUUID()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("prom-photos")
          .upload(avatarPath, photo, { contentType: photo.type });
        if (uploadError) throw uploadError;
      }

      const { error } = await supabase.rpc("review_prom_nomination", {
        p_nomination_id: nomination.id,
        p_status: status,
        p_avatar_path: avatarPath,
      });
      if (error) {
        if (avatarPath) {
          const { error: removeError } = await supabase.storage
            .from("prom-photos")
            .remove([avatarPath]);
          if (removeError) {
            throw new Error(
              `${error.message} Photo cleanup failed: ${removeError.message}`,
            );
          }
        }
        throw error;
      }

      toast.success(
        status === "approved"
          ? `${nomination.nominee_name} approved as a nominee.`
          : "Nomination declined.",
      );
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["nominations", eventId] }),
        qc.invalidateQueries({ queryKey: ["candidates", eventId] }),
      ]);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not review nomination.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      style={{
        padding: 12,
        marginBottom: 8,
        border: "1px solid var(--border)",
        borderRadius: 10,
      }}
    >
      <div style={{ fontWeight: 700 }}>{nomination.nominee_name}</div>
      <div
        style={{
          margin: "4px 0 8px",
          color: "var(--muted-foreground)",
          fontSize: 12,
        }}
      >
        Prom {nomination.category} · {nomination.reason || "No reason provided"}
      </div>
      <div
        style={{
          display: "flex",
          gap: 8,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <label style={{ fontSize: 12 }}>
          Optional photo{" "}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const message = validatePhoto(file);
              if (message) {
                toast.error(message);
                return;
              }
              setPhoto(file);
            }}
          />
        </label>
        <button
          type="button"
          disabled={busy}
          onClick={() => void review("approved")}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            padding: "7px 10px",
            border: 0,
            borderRadius: 8,
            background: "var(--primary)",
            color: "var(--primary-foreground)",
            fontWeight: 600,
          }}
        >
          <Check size={14} /> Approve
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void review("rejected")}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            padding: "7px 10px",
            border: "1px solid var(--border)",
            borderRadius: 8,
            background: "transparent",
            fontWeight: 600,
          }}
        >
          <X size={14} /> Decline
        </button>
      </div>
    </div>
  );
}

function CandidatesPanel() {
  const { user } = usePromBook();
  const { data: event } = usePromEvent();
  const { data: candidates, isLoading, isError } = useCandidates();
  const qc = useQueryClient();
  const canManageCandidates = Boolean(event && !event.voting_starts_at);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<"queen" | "king">("queen");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function pickAvatar(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const message = validatePhoto(f);
    if (message) {
      toast.error(message);
      return;
    }
    setAvatarFile(f);
    setAvatarPreview(URL.createObjectURL(f));
  }

  async function addCandidate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    if (!canManageCandidates) {
      toast.error("Nominees cannot be changed after voting starts.");
      return;
    }
    setBusy(true);
    try {
      let avatar_url: string | null = null;

      if (avatarFile) {
        if (!user) throw new Error("Sign in to upload a nominee photo.");
        const ext =
          avatarFile.type === "image/png"
            ? "png"
            : avatarFile.type === "image/webp"
              ? "webp"
              : "jpg";
        const path = `${user.id}/candidates/${crypto.randomUUID()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("prom-photos")
          .upload(path, avatarFile, { contentType: avatarFile.type });
        if (upErr) throw upErr;
        avatar_url = path;
      }

      const { error } = await supabase.from("candidates").insert({
        display_name: name.trim(),
        category,
        event_id: eventId,
        portrait_index: 0,
        ...(avatar_url ? { avatar_url } : {}),
      });
      if (error) throw error;

      toast.success(`${name} added as a nominee.`);
      setName("");
      setCategory("queen");
      setAvatarFile(null);
      setAvatarPreview(null);
      setAdding(false);
      await qc.invalidateQueries({ queryKey: ["candidates"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not add nominee.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string, nameLabel: string) {
    if (!confirm(`Remove ${nameLabel} from the nominees?`)) return;
    const { error } = await supabase.from("candidates").delete().eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success(`${nameLabel} removed.`);
      await qc.invalidateQueries({ queryKey: ["candidates"] });
    }
  }

  return (
    <div className="admin-section">
      <VotingControls />
      <NominationQueue />

      {/* Add nominee button */}
      <button
        disabled={!canManageCandidates}
        onClick={() => setAdding((v) => !v)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "11px 16px",
          borderRadius: 10,
          border: "1px solid var(--border)",
          background: adding ? "var(--secondary)" : "var(--primary)",
          color: adding ? "var(--foreground)" : "var(--primary-foreground)",
          fontWeight: 600,
          fontSize: 14,
          cursor: canManageCandidates ? "pointer" : "not-allowed",
          opacity: canManageCandidates ? 1 : 0.6,
          marginBottom: 20,
        }}
      >
        <Plus size={16} />
        {adding ? "Cancel" : "Add nominee"}
      </button>

      {/* Add form */}
      {adding && (
        <form
          onSubmit={(e) => void addCandidate(e)}
          style={{
            background: "var(--secondary)",
            borderRadius: 12,
            padding: 16,
            marginBottom: 20,
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 14 }}>New nominee</div>

          {/* Avatar picker */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
            <div
              style={{
                width: 60, height: 60, borderRadius: "50%",
                background: "var(--border)",
                display: "flex", alignItems: "center", justifyContent: "center",
                overflow: "hidden", flexShrink: 0,
              }}
            >
              {avatarPreview ? (
                <img src={avatarPreview} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                <UserRound size={24} color="var(--muted-foreground)" />
              )}
            </div>
            <label
              style={{
                padding: "8px 14px",
                borderRadius: 8,
                border: "1px solid var(--border)",
                background: "var(--card)",
                fontWeight: 600,
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              Upload photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                style={{ display: "none" }}
                onChange={pickAvatar}
              />
            </label>
          </div>

          <label className="field">
            Full name
            <input
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nominee's full name"
            />
          </label>
          <label className="field">
            Category
            <select value={category} onChange={(e) => setCategory(e.target.value as "queen" | "king")}>
              <option value="queen">Prom Queen</option>
              <option value="king">Prom King</option>
            </select>
          </label>
          <button
            type="submit"
            disabled={busy}
            style={{
              width: "100%",
              padding: "12px",
              borderRadius: 10,
              border: "none",
              background: "var(--primary)",
              color: "var(--primary-foreground)",
              fontWeight: 700,
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            {busy ? "Adding…" : "Add nominee"}
          </button>
        </form>
      )}

      {/* Candidate list */}
      {isLoading && (
        <div style={{ padding: "24px 0", textAlign: "center", color: "var(--muted-foreground)", fontSize: 13 }}>
          Loading…
        </div>
      )}
      {isError && (
        <p style={{ color: "var(--destructive)", fontSize: 13 }}>
          Could not load nominees. Refresh and try again.
        </p>
      )}

      {["queen", "king"].map((cat) => {
        const group = candidates?.filter((c) => c.category === cat) ?? [];
        if (!group.length) return null;
        return (
          <div key={cat} style={{ marginBottom: 20 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: 1.2,
                color: "var(--muted-foreground)",
                textTransform: "uppercase",
                marginBottom: 10,
              }}
            >
              Prom {cat === "queen" ? "Queen" : "King"} nominees
            </div>
            {group.map((c) => (
              <div
                key={c.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "12px 0",
                  borderBottom: "1px solid var(--border)",
                }}
              >
                <div
                  style={{
                    width: 44, height: 44, borderRadius: "50%",
                    overflow: "hidden", background: "var(--secondary)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  {c.avatar_url ? (
                    <img src={c.avatar_url} alt={c.display_name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (
                    <UserRound size={20} color="var(--muted-foreground)" />
                  )}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{c.display_name}</div>
                  <div style={{ fontSize: 12, color: "var(--muted-foreground)" }}>
                    Prom {cat === "queen" ? "Queen" : "King"} · Nominee
                  </div>
                </div>
                <button
                  disabled={!canManageCandidates}
                  onClick={() => void remove(c.id, c.display_name)}
                  style={{
                    width: 36, height: 36, borderRadius: "50%",
                    background: "var(--secondary)",
                    border: "none", display: "flex", alignItems: "center", justifyContent: "center",
                    cursor: canManageCandidates ? "pointer" : "not-allowed",
                    opacity: canManageCandidates ? 1 : 0.5,
                    color: "var(--destructive)",
                  }}
                  aria-label={`Remove ${c.display_name}`}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        );
      })}

      {!isLoading && !isError && !candidates?.length && (
        <div className="empty-state" style={{ paddingTop: 24 }}>
          <Crown size={36} />
          <h3>No nominees yet.</h3>
          <p>Add students to appear on the voting page.</p>
        </div>
      )}
    </div>
  );
}

// ── Results panel ─────────────────────────────────────────────────────────────

function ResultsPanel() {
  const { data: candidates } = useCandidates();
  const { data: event } = usePromEvent();
  const now = useCurrentTime();
  const resultsRevealed =
    Boolean(event?.voting_starts_at) &&
    Boolean(event && new Date(event.voting_closes_at).getTime() <= now);
  const { data: tally } = useVoteTally(resultsRevealed);

  const total = Object.values(tally ?? {}).reduce((a, b) => a + b, 0);

  if (!resultsRevealed) {
    return (
      <div className="admin-section">
        <div className="empty-state" style={{ paddingTop: 24 }}>
          <BarChart2 size={36} />
          <h3>Results are hidden during voting.</h3>
          <p>Vote totals will be revealed when voting closes.</p>
        </div>
      </div>
    );
  }

  if (!candidates?.length) {
    return (
      <div className="admin-section">
        <div className="empty-state" style={{ paddingTop: 24 }}>
          <BarChart2 size={36} />
          <h3>No nominees yet.</h3>
          <p>Add nominees to see vote results here.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-section">
      <div
        style={{
          fontSize: 13,
          color: "var(--muted-foreground)",
          marginBottom: 20,
        }}
      >
        Total votes cast:{" "}
        <strong style={{ color: "var(--foreground)" }}>{total}</strong>
      </div>

      {["queen", "king"].map((cat) => {
        const group = candidates.filter((c) => c.category === cat);
        if (!group.length) return null;
        const catTotal = group.reduce(
          (sum, c) => sum + (tally?.[c.id] ?? 0),
          0,
        );
        const winners = new Set(winningCandidateIds(group, tally ?? {}));

        return (
          <div key={cat} style={{ marginBottom: 28 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: 1.2,
                color: "var(--muted-foreground)",
                textTransform: "uppercase",
                marginBottom: 14,
              }}
            >
              Prom {cat === "queen" ? "Queen" : "King"}
            </div>
            {group
              .slice()
              .sort((a, b) => (tally?.[b.id] ?? 0) - (tally?.[a.id] ?? 0))
              .map((c) => {
                const votes = tally?.[c.id] ?? 0;
                const pct =
                  catTotal > 0 ? Math.round((votes / catTotal) * 100) : 0;
                return (
                  <div key={c.id} className="vote-bar-wrap">
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: "50%",
                        overflow: "hidden",
                        background: "var(--secondary)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {c.avatar_url ? (
                        <img
                          src={c.avatar_url}
                          alt={c.display_name}
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                          }}
                        />
                      ) : (
                        <UserRound size={16} color="var(--muted-foreground)" />
                      )}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: 13,
                          fontWeight: 600,
                          marginBottom: 4,
                        }}
                      >
                        <span>
                          {c.display_name}
                          {winners.has(c.id) && (
                            <strong
                              style={{ marginLeft: 8, color: "var(--primary)" }}
                            >
                              {winners.size > 1 ? "Co-winner" : "Winner"}
                            </strong>
                          )}
                        </span>
                        <span>
                          {votes} vote{votes !== 1 ? "s" : ""} · {pct}%
                        </span>
                      </div>
                      <div className="vote-bar-bg">
                        <div
                          className="vote-bar-fill"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        );
      })}
    </div>
  );
}
