import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Search, UserRound, MessageCircle, Heart, X, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { pageHead } from "@/lib/prombook";
import { usePeople, useUserPosts, useRequests } from "@/lib/prombook-data";
import { usePromBook } from "@/components/prombook-context";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";

export const Route = createFileRoute("/discover")({
  component: Discover,
  head: () =>
    pageHead("Discover people", "Find your prom community and connect with fellow students."),
});

type Profile = {
  id: string;
  display_name: string;
  bio: string;
  interests: string;
  grade: string;
  avatar_url: string | null;
  date_status: string;
  visibility: string;
  school_id: string;
  is_admin: boolean;
};

function ProfileSheet({
  person,
  onClose,
}: {
  person: Profile;
  onClose: () => void;
}) {
  const { user, requireUser } = usePromBook();
  const { data: requests } = useRequests();
  const { data: posts } = useUserPosts(person.id);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const sent = requests?.find(
    (r) => r.sender_id === user?.id && r.recipient_id === person.id,
  );

  async function sendRequest() {
    if (!requireUser() || !user) return;
    setBusy(true);
    const { error } = await supabase
      .from("date_requests")
      .insert({ sender_id: user.id, recipient_id: person.id });
    if (error) {
      if (error.code === "23505") toast.info("Request already sent.");
      else toast.error(error.message);
    } else {
      toast.success("Date request sent!");
      await qc.invalidateQueries({ queryKey: ["requests"] });
    }
    setBusy(false);
  }

  async function openDm() {
    if (!requireUser() || !user) return;
    // Find or create an accepted request / thread
    const existing = requests?.find(
      (r) =>
        r.status === "accepted" &&
        ((r.sender_id === user.id && r.recipient_id === person.id) ||
          (r.sender_id === person.id && r.recipient_id === user.id)),
    );
    if (existing) {
      onClose();
      await navigate({ to: "/messages", search: { thread: existing.id } });
    } else {
      toast.info("Send a date request first — you can chat once it's accepted.");
    }
  }

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />

        {/* Profile header */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            padding: "0 20px 20px",
            textAlign: "center",
            gap: 8,
          }}
        >
          <div
            className="profile-avatar"
            style={{ width: 80, height: 80, margin: "0 auto" }}
          >
            {person.avatar_url ? (
              <img src={person.avatar_url} alt={person.display_name} />
            ) : (
              <UserRound size={30} color="var(--muted-foreground)" />
            )}
          </div>
          <div style={{ fontWeight: 700, fontSize: 18 }}>{person.display_name}</div>
          <div style={{ color: "var(--muted-foreground)", fontSize: 13 }}>{person.grade}</div>
          {person.bio && (
            <div style={{ fontSize: 13, lineHeight: 1.6 }}>{person.bio}</div>
          )}
          {person.interests && (
            <div style={{ fontSize: 12, color: "var(--primary)" }}>{person.interests}</div>
          )}
          <div
            style={{
              fontSize: 12,
              color: "var(--muted-foreground)",
              background: "var(--secondary)",
              borderRadius: 20,
              padding: "4px 12px",
            }}
          >
            {person.date_status === "searching"
              ? "Looking for a prom date"
              : person.date_status === "matched"
                ? "Has a prom date"
                : "Going with friends"}
          </div>

          {/* Action buttons */}
          {user?.id !== person.id && (
            <div style={{ display: "flex", gap: 10, marginTop: 8, width: "100%" }}>
              <button
                onClick={() => void sendRequest()}
                disabled={!!sent || busy}
                style={{
                  flex: 1,
                  padding: "11px",
                  borderRadius: 10,
                  border: "1px solid var(--border)",
                  background: sent ? "var(--secondary)" : "var(--primary)",
                  color: sent ? "var(--muted-foreground)" : "var(--primary-foreground)",
                  fontWeight: 600,
                  fontSize: 14,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  cursor: sent ? "default" : "pointer",
                }}
              >
                <Heart size={16} />
                {sent
                  ? sent.status === "accepted"
                    ? "Matched ♥"
                    : "Requested"
                  : busy
                    ? "Sending…"
                    : "Date request"}
              </button>
              <button
                onClick={() => void openDm()}
                style={{
                  flex: 1,
                  padding: "11px",
                  borderRadius: 10,
                  border: "1px solid var(--border)",
                  background: "var(--card)",
                  fontWeight: 600,
                  fontSize: 14,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  cursor: "pointer",
                }}
              >
                <MessageCircle size={16} />
                Message
              </button>
            </div>
          )}
        </div>

        {/* Post grid */}
        {(posts?.length ?? 0) > 0 && (
          <>
            <div
              style={{
                borderTop: "1px solid var(--border)",
                padding: "12px 20px 8px",
                fontWeight: 600,
                fontSize: 13,
              }}
            >
              Posts
            </div>
            <div className="post-grid" style={{ gap: 2 }}>
              {posts?.map((p) => (
                <div className="post-thumb" key={p.id}>
                  <img src={p.image_url} alt="" />
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Discover() {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Profile | null>(null);
  const { data: people, isLoading } = usePeople(search);

  return (
    <div className="page">
      {/* Search bar */}
      <div className="search-bar">
        <Search size={16} color="var(--muted-foreground)" />
        <input
          placeholder="Search people…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search people"
        />
        {search && (
          <button
            onClick={() => setSearch("")}
            style={{ background: "none", border: "none", padding: 0, color: "var(--muted-foreground)", display: "flex" }}
          >
            <X size={16} />
          </button>
        )}
      </div>

      {isLoading && (
        <div style={{ padding: "40px 0", textAlign: "center", color: "var(--muted-foreground)", fontSize: 13 }}>
          Loading…
        </div>
      )}

      {!isLoading && !people?.length && (
        <div className="empty-state">
          <UserRound size={36} />
          <h3>{search ? "No one found." : "No students yet."}</h3>
          <p>
            {search
              ? "Try a different name."
              : "Students appear here when they set their profile to visible."}
          </p>
        </div>
      )}

      <div className="people-grid">
        {people?.map((p) => (
          <button
            key={p.id}
            className="person-card"
            onClick={() => setSelected(p as Profile)}
            style={{ background: "none", border: "none", cursor: "pointer", textAlign: "left", padding: 0 }}
          >
            <div className="person-photo">
              {p.avatar_url ? (
                <img src={p.avatar_url} alt={p.display_name} />
              ) : (
                <UserRound size={36} color="var(--muted-foreground)" />
              )}
            </div>
            <div className="person-info">
              <div className="person-name">{p.display_name}</div>
              <div className="person-grade">{p.grade}</div>
            </div>
          </button>
        ))}
      </div>

      {selected && (
        <ProfileSheet person={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
