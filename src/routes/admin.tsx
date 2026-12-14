import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { Crown, Plus, Trash2, BarChart2, Shield, UserRound } from "lucide-react";
import { toast } from "sonner";
import { pageHead } from "@/lib/prombook";
import { usePromBook } from "@/components/prombook-context";
import { useCandidates, useVoteTally } from "@/lib/prombook-data";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";

export const Route = createFileRoute("/admin")({
  component: AdminDashboard,
  head: () => pageHead("Admin Dashboard", "Manage prom royalty nominees and view vote results."),
});

const DEFAULT_EVENT_ID = "00000000-0000-4000-8000-000000000002";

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

function CandidatesPanel() {
  const { data: candidates, isLoading } = useCandidates();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<"queen" | "king">("queen");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function pickAvatar(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setAvatarFile(f);
    setAvatarPreview(URL.createObjectURL(f));
  }

  async function addCandidate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      let avatar_url: string | null = null;

      if (avatarFile) {
        const ext = avatarFile.type === "image/png" ? "png" : "jpg";
        const path = `candidates/${crypto.randomUUID()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("prom-photos")
          .upload(path, avatarFile, { contentType: avatarFile.type });
        if (upErr) throw upErr;
        const { data: signed } = await supabase.storage
          .from("prom-photos")
          .createSignedUrl(path, 60 * 60 * 24 * 365);
        avatar_url = signed?.signedUrl ?? null;
      }

      const { error } = await supabase.from("candidates").insert({
        display_name: name.trim(),
        category,
        event_id: DEFAULT_EVENT_ID,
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
      {/* Add nominee button */}
      <button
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
          cursor: "pointer",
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
                  onClick={() => void remove(c.id, c.display_name)}
                  style={{
                    width: 36, height: 36, borderRadius: "50%",
                    background: "var(--secondary)",
                    border: "none", display: "flex", alignItems: "center", justifyContent: "center",
                    cursor: "pointer", color: "var(--destructive)",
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

      {!isLoading && !candidates?.length && (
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
  const { data: tally } = useVoteTally();

  const total = Object.values(tally ?? {}).reduce((a, b) => a + b, 0);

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
      <div style={{ fontSize: 13, color: "var(--muted-foreground)", marginBottom: 20 }}>
        Total votes cast: <strong style={{ color: "var(--foreground)" }}>{total}</strong>
      </div>

      {["queen", "king"].map((cat) => {
        const group = candidates.filter((c) => c.category === cat);
        if (!group.length) return null;
        const catTotal = group.reduce((sum, c) => sum + (tally?.[c.id] ?? 0), 0);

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
                const pct = catTotal > 0 ? Math.round((votes / catTotal) * 100) : 0;
                return (
                  <div key={c.id} className="vote-bar-wrap">
                    <div
                      style={{
                        width: 36, height: 36, borderRadius: "50%",
                        overflow: "hidden", background: "var(--secondary)",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {c.avatar_url ? (
                        <img src={c.avatar_url} alt={c.display_name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      ) : (
                        <UserRound size={16} color="var(--muted-foreground)" />
                      )}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                        <span>{c.display_name}</span>
                        <span>{votes} vote{votes !== 1 ? "s" : ""} · {pct}%</span>
                      </div>
                      <div className="vote-bar-bg">
                        <div className="vote-bar-fill" style={{ width: `${pct}%` }} />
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
