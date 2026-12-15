import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  UserRound, Heart, MessageCircle, Crown, CalendarDays,
  ArrowRight, Camera, Search, Settings, Edit3,
} from "lucide-react";
import { pageHead, timeAgo, winningCandidateIds } from "@/lib/prombook";
import { usePromBook } from "@/components/prombook-context";
import {
  useCandidates,
  useConversations,
  usePromEvent,
  useRequests,
  useVoteTally,
} from "@/lib/prombook-data";
import { AccountGate } from "@/components/account-gate";

export const Route = createFileRoute("/dashboard")({
  component: Dashboard,
  head: () => pageHead("Dashboard", "Your PromBook hub — profile, matches, and prom details."),
});

function Dashboard() {
  const { user, profile } = usePromBook();

  if (!user || !profile) {
    return (
      <div className="page-pad">
        <AccountGate title="Sign in to access your dashboard." />
      </div>
    );
  }

  return (
    <div className="page">
      {/* ── Profile summary ── */}
      <div className="dash-profile-card">
        <div className="dash-avatar">
          {profile.avatar_url ? (
            <img src={profile.avatar_url} alt="Your profile" />
          ) : (
            <UserRound size={34} color="var(--muted-foreground)" />
          )}
        </div>
        <div className="dash-profile-info">
          <div className="dash-name">{profile.display_name}</div>
          <div className="dash-grade">{profile.grade}</div>
          <div className={`dash-status dash-status--${profile.date_status}`}>
            {profile.date_status === "searching"
              ? "🔍 Looking for a prom date"
              : profile.date_status === "matched"
                ? "💕 Has a prom date"
                : "🎉 Going with friends"}
          </div>
        </div>
        <Link to="/profile" className="dash-edit-btn" aria-label="Edit profile">
          <Edit3 size={16} />
        </Link>
      </div>

      {/* ── Bio preview ── */}
      {profile.bio && (
        <div className="dash-bio-row">
          <p>{profile.bio}</p>
        </div>
      )}

      {/* ── Quick actions ── */}
      <div className="dash-section-label">Quick actions</div>
      <div className="dash-quick-grid">
        <Link to="/discover" className="dash-quick-btn">
          <Search size={20} />
          <span>Find a date</span>
        </Link>
        <Link to="/camera" className="dash-quick-btn">
          <Camera size={20} />
          <span>Post moment</span>
        </Link>
        <Link to="/messages" className="dash-quick-btn">
          <MessageCircle size={20} />
          <span>Messages</span>
        </Link>
        <Link to="/voting" className="dash-quick-btn">
          <Crown size={20} />
          <span>Vote royalty</span>
        </Link>
      </div>

      {/* ── Matches & chats ── */}
      <MatchesPanel />

      {/* ── School prom ── */}
      <PromPanel />
      <RoyaltyPanel />

      {/* ── Settings ── */}
      <div style={{ padding: "0 14px 8px" }}>
        <Link to="/settings" className="dash-settings-row">
          <Settings size={16} />
          Settings &amp; Privacy
          <ArrowRight size={14} style={{ marginLeft: "auto" }} />
        </Link>
      </div>
    </div>
  );
}

/* ── Matches & chats panel ─────────────────────────────────────────────── */
function MatchesPanel() {
  const { data: convos, isLoading: loadingConvos } = useConversations();
  const { data: requests } = useRequests();

  const pendingIn = requests?.filter(
    (r) => r.status === "pending",
  ) ?? [];

  return (
    <div className="dash-panel">
      <div className="dash-panel-header">
        <Heart size={16} />
        Matches &amp; Chats
        {pendingIn.length > 0 && (
          <span className="dash-badge">{pendingIn.length}</span>
        )}
        <Link to="/messages" className="dash-panel-link">
          See all <ArrowRight size={13} />
        </Link>
      </div>

      {/* Pending requests notice */}
      {pendingIn.length > 0 && (
        <Link to="/messages" className="dash-request-notice">
          <Heart size={14} />
          {pendingIn.length} date request{pendingIn.length > 1 ? "s" : ""} waiting for you
          <ArrowRight size={13} style={{ marginLeft: "auto" }} />
        </Link>
      )}

      {/* Recent conversations */}
      {loadingConvos ? (
        <div className="dash-loading">Loading chats…</div>
      ) : !convos?.length ? (
        <div className="dash-empty-row">
          <MessageCircle size={20} />
          <span>No chats yet. Accept a date request to unlock messaging.</span>
        </div>
      ) : (
        convos.slice(0, 3).map((c) => (
          <Link key={c.id} to="/messages" search={{ thread: c.id }} className="dash-convo-row">
            <div className="avatar-sm">
              {c.other_avatar ? (
                <img src={c.other_avatar} alt="" />
              ) : (
                <UserRound size={15} color="var(--muted-foreground)" />
              )}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="dash-convo-name">{c.other_name}</div>
              <div className="dash-convo-preview">{c.last_body}</div>
            </div>
            <div className="dash-convo-time">{timeAgo(c.last_at)}</div>
          </Link>
        ))
      )}
    </div>
  );
}

/* ── School prom panel ─────────────────────────────────────────────────── */
function PromPanel() {
  return (
    <div className="dash-panel">
      <div className="dash-panel-header">
        <CalendarDays size={16} />
        School Prom
        <Link to="/prom-details" className="dash-panel-link">
          Details <ArrowRight size={13} />
        </Link>
      </div>
      <Link to="/prom-details" className="dash-prom-preview">
        <div className="dash-prom-emoji">🎉</div>
        <div>
          <div className="dash-prom-name">Prom Night 2025</div>
          <div className="dash-prom-meta">View date, time, venue &amp; theme</div>
        </div>
        <ArrowRight size={16} style={{ marginLeft: "auto", color: "var(--muted-foreground)" }} />
      </Link>
    </div>
  );
}

function RoyaltyPanel() {
  const { data: event, isError: eventError } = usePromEvent();
  const { data: candidates, isError: candidatesError } = useCandidates();
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const resultsRevealed =
    Boolean(event?.voting_starts_at) &&
    Boolean(event && new Date(event.voting_closes_at).getTime() <= now);
  const { data: tally } = useVoteTally(resultsRevealed);

  return (
    <div className="dash-panel">
      <div className="dash-panel-header">
        <Crown size={16} />
        Prom Royalty
        <Link to="/voting" className="dash-panel-link">
          Voting <ArrowRight size={13} />
        </Link>
      </div>
      {eventError || candidatesError ? (
        <div className="dash-empty-row">Could not load royalty results.</div>
      ) : !event ? (
        <div className="dash-empty-row">
          The school prom event is unavailable.
        </div>
      ) : !resultsRevealed ? (
        <div className="dash-empty-row">
          Final winners will appear here after voting closes.
        </div>
      ) : (
        (["queen", "king"] as const).map((category) => {
          const nominees =
            candidates?.filter(
              (candidate) => candidate.category === category,
            ) ?? [];
          const winners = new Set(winningCandidateIds(nominees, tally ?? {}));
          const winnerNames = nominees
            .filter((candidate) => winners.has(candidate.id))
            .map((candidate) => candidate.display_name);

          return (
            <div
              key={category}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "12px 14px",
                borderTop: "1px solid var(--border)",
              }}
            >
              <Crown size={18} color="var(--primary)" />
              <div>
                <div style={{ fontSize: 11, color: "var(--muted-foreground)" }}>
                  Prom {category}
                </div>
                <strong>
                  {winnerNames.length
                    ? winnerNames.join(" & ")
                    : "No votes cast"}
                </strong>
                {winnerNames.length > 1 && (
                  <span
                    style={{
                      marginLeft: 6,
                      color: "var(--primary)",
                      fontSize: 12,
                    }}
                  >
                    Co-winners
                  </span>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
