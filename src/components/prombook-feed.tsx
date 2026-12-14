import { useState, useRef, useCallback } from "react";
import {
  Heart,
  MessageCircle,
  Bookmark,
  Send as SendIcon,
  X,
  Send,
  UserRound,
  Plus,
} from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePromBook } from "./prombook-context";
import {
  usePosts,
  useToggleLike,
  useComments,
  type PostWithMeta,
} from "@/lib/prombook-data";
import { timeAgo, isActiveStory } from "@/lib/prombook";
import { useQueryClient } from "@tanstack/react-query";

// ── Story bar ────────────────────────────────────────────────────────────────

type StoryItem = {
  id: string;
  user_id: string;
  image_url: string;
  name: string;
  avatar: string | null;
  created_at: string;
};

function StoryViewer({
  stories,
  startIndex,
  onClose,
}: {
  stories: StoryItem[];
  startIndex: number;
  onClose: () => void;
}) {
  const [idx, setIdx] = useState(startIndex);
  const story = stories[idx];
  if (!story) return null;

  function prev() {
    if (idx > 0) setIdx(idx - 1);
    else onClose();
  }
  function next() {
    if (idx < stories.length - 1) setIdx(idx + 1);
    else onClose();
  }

  return (
    <div className="story-viewer" onClick={next}>
      <img src={story.image_url} alt={story.name} />

      {/* progress bars */}
      <div className="story-viewer-top">
        <div className="story-progress-bars">
          {stories.map((_, i) => (
            <div className="story-progress-bar" key={i}>
              <div
                className={`story-progress-fill ${i < idx ? "done" : i === idx ? "playing" : ""}`}
              />
            </div>
          ))}
        </div>
        <div className="story-viewer-info">
          <div className="avatar-sm">
            {story.avatar ? (
              <img src={story.avatar} alt="" />
            ) : (
              <UserRound size={16} color="var(--muted-foreground)" />
            )}
          </div>
          <div>
            <div className="story-viewer-name">{story.name}</div>
            <div className="story-viewer-time">{timeAgo(story.created_at)}</div>
          </div>
          <button className="story-viewer-close" onClick={(e) => { e.stopPropagation(); onClose(); }}>
            <X size={22} />
          </button>
        </div>
      </div>

      {/* tap zones */}
      <div className="story-tap-left" onClick={(e) => { e.stopPropagation(); prev(); }} />
      <div className="story-tap-right" onClick={(e) => { e.stopPropagation(); next(); }} />
    </div>
  );
}

export function Stories() {
  const { data: posts } = usePosts();
  const { profile, requireUser } = usePromBook();
  const navigate = useNavigate();
  const [viewerIdx, setViewerIdx] = useState<number | null>(null);

  const stories: StoryItem[] = (posts ?? [])
    .filter((p) => p.kind === "story" && isActiveStory(p.created_at))
    .map((p) => ({
      id: p.id,
      user_id: p.user_id,
      image_url: p.image_url,
      name: p.profiles?.display_name ?? "Student",
      avatar: p.profiles?.avatar_url ?? null,
      created_at: p.created_at,
    }));

  return (
    <>
      <div className="stories-scroll">
        <div>
          <button
            className="story-item"
            onClick={() => {
              if (requireUser()) void navigate({ to: "/camera", search: { mode: "story" } });
            }}
          >
            <div className="story-ring add-ring">
              <div className="story-inner">
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt="" />
                ) : (
                  <UserRound size={22} color="var(--muted-foreground)" />
                )}
              </div>
              <span className="story-plus">
                <Plus size={12} strokeWidth={3} />
              </span>
            </div>
          </button>
          <span className="story-name">Your story</span>
        </div>

        {/* Real stories */}
        {stories.map((s, i) => (
          <div key={s.id}>
            <button className="story-item" onClick={() => setViewerIdx(i)}>
              <div className="story-ring">
                <div className="story-inner">
                  {s.avatar ? <img src={s.avatar} alt={s.name} /> : <UserRound size={22} color="var(--muted-foreground)" />}
                </div>
              </div>
            </button>
            <span className="story-name">{s.name.split(" ")[0]}</span>
          </div>
        ))}
      </div>

      {viewerIdx !== null && (
        <StoryViewer
          stories={stories}
          startIndex={viewerIdx}
          onClose={() => setViewerIdx(null)}
        />
      )}
    </>
  );
}

// ── Comments sheet ───────────────────────────────────────────────────────────

function CommentsSheet({ postId, onClose }: { postId: string; onClose: () => void }) {
  const { user, requireUser } = usePromBook();
  const { data: comments } = useComments(postId);
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!requireUser() || !body.trim() || !user) return;
    setBusy(true);
    const { error } = await supabase
      .from("post_comments")
      .insert({ post_id: postId, user_id: user.id, body: body.trim() });
    if (error) toast.error(error.message);
    else {
      setBody("");
      await qc.invalidateQueries({ queryKey: ["comments", postId] });
      await qc.invalidateQueries({ queryKey: ["posts"] });
    }
    setBusy(false);
  }

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-header">
          <span className="sheet-title">Comments</span>
          <button onClick={onClose} style={{ background: "none", border: "none", padding: 4, color: "var(--muted-foreground)" }}>
            <X size={20} />
          </button>
        </div>
        <div style={{ padding: "12px 0", maxHeight: "55dvh", overflowY: "auto" }}>
          {!comments?.length ? (
            <div className="empty-state" style={{ padding: "24px" }}>
              <p>No comments yet. Be the first!</p>
            </div>
          ) : (
            comments.map((c) => (
              <div key={c.id} style={{ display: "flex", gap: 10, padding: "10px 20px" }}>
                <div className="avatar-sm">
                  {c.profiles?.avatar_url ? (
                    <img src={c.profiles.avatar_url} alt="" />
                  ) : (
                    <UserRound size={15} color="var(--muted-foreground)" />
                  )}
                </div>
                <div style={{ flex: 1 }}>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>
                    {c.profiles?.display_name ?? "Student"}
                  </span>{" "}
                  <span style={{ fontSize: 13 }}>{c.body}</span>
                  <div style={{ fontSize: 11, color: "var(--muted-foreground)", marginTop: 2 }}>
                    {timeAgo(c.created_at)}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
        <div className="chat-input-row" style={{ paddingBottom: 16 }}>
          <input
            placeholder="Add a comment…"
            value={body}
            maxLength={500}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void submit(); } }}
          />
          <button
            onClick={() => void submit()}
            disabled={busy || !body.trim()}
            style={{ background: "none", border: "none", color: "var(--primary)", padding: "0 4px" }}
          >
            <Send size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Post card ────────────────────────────────────────────────────────────────

function PostCard({ post }: { post: PostWithMeta }) {
  const { requireUser } = usePromBook();
  const toggleLike = useToggleLike(post.id);
  const [saved, setSaved] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [heartAnim, setHeartAnim] = useState(false);
  const lastTap = useRef(0);

  const handleDoubleTap = useCallback(() => {
    const now = Date.now();
    if (now - lastTap.current < 350) {
      if (!requireUser()) return;
      if (!post.liked) {
        toggleLike.mutate(post.liked);
        setHeartAnim(true);
        setTimeout(() => setHeartAnim(false), 700);
      }
    }
    lastTap.current = now;
  }, [post.liked, requireUser, toggleLike]);

  return (
    <>
      <article className="post-card">
        {/* Header */}
        <div className="post-header">
          <div className="post-avatar">
            {post.profiles?.avatar_url ? (
              <img src={post.profiles.avatar_url} alt="" />
            ) : (
              <UserRound size={16} color="var(--muted-foreground)" />
            )}
          </div>
          <div style={{ flex: 1 }}>
            <div className="post-name">{post.profiles?.display_name ?? "Student"}</div>
            <div className="post-time">{timeAgo(post.created_at)}</div>
          </div>
        </div>

        {/* Photo with double-tap */}
        <div
          style={{ position: "relative", cursor: "pointer" }}
          onClick={handleDoubleTap}
        >
          <img src={post.image_url} className="post-photo" alt={post.caption || "Prom moment"} />
          {heartAnim && (
            <div
              className="heart-pop"
              style={{ top: "50%", left: "50%", transform: "translate(-50%,-50%)" }}
            >
              ❤️
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="post-actions">
          <button
            className={`post-action-btn ${post.liked ? "liked" : ""}`}
            onClick={() => { if (requireUser()) toggleLike.mutate(post.liked); }}
            aria-label={post.liked ? "Unlike" : "Like"}
          >
            <Heart size={22} fill={post.liked ? "currentColor" : "none"} />
          </button>
          <button
            className="post-action-btn"
            onClick={() => setShowComments(true)}
            aria-label="Comments"
          >
            <MessageCircle size={22} />
          </button>
          <button
            className="post-action-btn"
            onClick={() => {
              void navigator.clipboard
                .writeText(window.location.origin + "/")
                .then(() => toast.success("Link copied!"));
            }}
            aria-label="Share"
          >
            <SendIcon size={22} />
          </button>
          <button
            className={`post-action-btn post-save ${saved ? "saved" : ""}`}
            onClick={() => { if (requireUser()) setSaved((s) => !s); }}
            aria-label={saved ? "Unsave" : "Save"}
          >
            <Bookmark size={22} fill={saved ? "currentColor" : "none"} />
          </button>
        </div>

        {/* Likes */}
        {post.likes_count > 0 && (
          <div className="post-likes">{post.likes_count.toLocaleString()} {post.likes_count === 1 ? "like" : "likes"}</div>
        )}

        {/* Caption */}
        {post.caption && (
          <p className="post-caption">
            <strong>{post.profiles?.display_name?.split(" ")[0] ?? "Student"}</strong>
            {post.caption}
          </p>
        )}

        {/* Comments link */}
        {post.comments_count > 0 && (
          <button className="post-comments-link" onClick={() => setShowComments(true)}>
            View all {post.comments_count} comment{post.comments_count !== 1 ? "s" : ""}
          </button>
        )}
      </article>

      {showComments && (
        <CommentsSheet postId={post.id} onClose={() => setShowComments(false)} />
      )}
    </>
  );
}

// ── Feed ─────────────────────────────────────────────────────────────────────

export function Feed() {
  const { data: posts, isError, isLoading } = usePosts();
  const feedPosts = posts?.filter((p) => p.kind === "post") ?? [];

  if (isLoading) {
    return (
      <div style={{ padding: "40px 0", textAlign: "center", color: "var(--muted-foreground)", fontSize: 13 }}>
        Loading…
      </div>
    );
  }

  if (isError) {
    return (
      <div style={{ padding: "24px 16px", color: "var(--destructive)", fontSize: 13 }}>
        Could not load posts. Please refresh.
      </div>
    );
  }

  if (!feedPosts.length) {
    return (
      <div className="empty-state" style={{ paddingTop: 60 }}>
        <Camera size={36} />
        <h3>No moments yet.</h3>
        <p>Be the first to share a prom moment with your school.</p>
        <Link
          to="/camera"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            background: "var(--primary)",
            color: "var(--primary-foreground)",
            padding: "10px 20px",
            borderRadius: 8,
            fontWeight: 600,
            fontSize: 14,
            textDecoration: "none",
            marginTop: 8,
          }}
        >
          <Camera size={16} />
          Share a moment
        </Link>
      </div>
    );
  }

  return (
    <>
      {feedPosts.map((p) => (
        <PostCard key={p.id} post={p} />
      ))}
    </>
  );
}

// Need Camera for the empty state import
function Camera({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}
